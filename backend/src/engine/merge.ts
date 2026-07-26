/**
 * Merge de propuestas: el unico sitio del backend que escribe sobre el grafo
 * publicado.
 *
 * Aqui vive el esqueleto que comparten conceptos y relaciones, porque las
 * garantias son las mismas para ambos y duplicarlas seria la forma mas facil de
 * que se desincronizaran:
 *
 *  1. Bloquea la propuesta y exige que este aprobada.
 *  2. Exige que quien fusiona no sea el autor (principio 6).
 *  3. Bloquea el DOMINIO antes de leer nada del grafo. Eso da event_seq denso,
 *     version_num sin colisiones y una revalidacion que ve un grafo estable.
 *  4. REVALIDA dentro de la transaccion. El informe guardado al aprobar solo
 *     informaba al revisor: entre aprobar y fusionar, otra propuesta pudo tomar
 *     el slug, deprecar un extremo o crear la misma arista.
 *  5. Delega la escritura en el merge especifico de la entidad.
 *  6. Anota exactamente un graph_event y cierra la propuesta como `merged`.
 *
 * Lo que no hace: UPDATE sobre una version ya existente. Nunca.
 */
import type { Kysely, Transaction } from "kysely";
import { db as defaultDb } from "../db/client.js";
import type { Database, EntityStatus, EntityType, ProposalKind } from "../db/schema.js";
import {
  ConflictError,
  NotFoundError,
  ValidationBlockedError,
  translateDatabaseError,
} from "../lib/errors.js";
import { runRules } from "../validation/registry.js";
import type { ValidationReport } from "../validation/types.js";
import {
  mergeConcept,
  resolveConceptProposalDomain,
  type ConceptProposalForMerge,
} from "./conceptMerge.js";
import { appendGraphEvent } from "./graphEvent.js";
import { lockDomain } from "./locks.js";
import { getProposalDetail, type ProposalDetail } from "./proposals.js";
import {
  mergeRelation,
  resolveRelationProposalDomain,
  type RelationProposalForMerge,
} from "./relationMerge.js";
import { assertCanReview, assertNotSelfReview, type CurrentUser } from "./users.js";

/** Descripcion legible de lo que el merge dejo en el grafo. */
export interface MergeOutcome {
  entityType: EntityType;
  entityId: string;
  /** Etiqueta humana: el slug de un concepto, o "origen -tipo-> destino". */
  label: string;
  fromVersionId: string | null;
  toVersionId: string;
  versionNum: number;
  status: EntityStatus;
  eventSeq: number;
  /** Solo en relaciones: el trio resultante, ya resuelto. */
  relation?: { sourceSlug: string; relationType: string; targetSlug: string };
  /** Solo en conceptos. */
  concept?: { slug: string };
}

export interface MergeResult {
  proposal: ProposalDetail;
  merged: MergeOutcome;
}

interface ProposalRow {
  id: string;
  kind: ProposalKind;
  author_id: string;
  payload: unknown;
  status: string;
  target_concept_id: string | null;
  target_relation_id: string | null;
}

function isRelationKind(kind: ProposalKind): boolean {
  return kind.endsWith("_relation");
}

function isConceptKind(kind: ProposalKind): boolean {
  return kind.endsWith("_concept");
}

export async function mergeProposal(
  proposalId: string,
  actor: CurrentUser,
  database: Kysely<Database> = defaultDb,
): Promise<MergeResult> {
  assertCanReview(actor);

  // La traduccion de errores de integridad se hace aqui, en el motor, y no solo
  // en el manejador de Express: el merge tiene que cumplir su contrato ("lanza
  // AppError") tambien cuando lo llama un test o un script, no solo una peticion
  // HTTP. Un error crudo del driver escapandose seria una fuga de la capa de datos.
  const outcome = await runTranslatingDbErrors(() =>
    database.transaction().execute(async (trx) => {
      const proposal = await trx
        .selectFrom("proposal")
        .select([
          "id",
          "kind",
          "author_id",
          "payload",
          "status",
          "target_concept_id",
          "target_relation_id",
        ])
        .where("id", "=", proposalId)
        .forUpdate()
        .executeTakeFirst();

      // 404, igual que en el resto del motor: no existir no es un conflicto.
      if (proposal === undefined) {
        throw new NotFoundError(`No existe la propuesta ${proposalId}.`);
      }

      assertNotSelfReview(actor, proposal.author_id);

      if (proposal.status !== "approved") {
        throw new ConflictError(
          `Solo se fusionan propuestas aprobadas. Esta esta en "${proposal.status}".`,
          { status: proposal.status },
        );
      }

      const domainId = await resolveDomain(trx, proposal);
      await lockDomain(trx, domainId);

      const report = await runRules(trx, {
        id: proposal.id,
        kind: proposal.kind,
        authorId: proposal.author_id,
        targetConceptId: proposal.target_concept_id,
        targetRelationId: proposal.target_relation_id,
        payload: proposal.payload,
      });

      // Si bloquea, se sale sin escribir. El informe se persiste fuera de esta
      // transaccion, porque el rollback lo borraria y el autor tiene que poder ver
      // por que se cayo el merge.
      if (!report.ok) {
        return { blocked: true as const, report };
      }

      const merged = await writeToGraph(trx, proposal);

      const eventSeq = await appendGraphEvent(trx, {
        domainId,
        proposalId: proposal.id,
        entityType: merged.entityType,
        entityId: merged.entityId,
        fromVersionId: merged.fromVersionId,
        toVersionId: merged.toVersionId,
      });

      await trx
        .updateTable("proposal")
        .set({
          status: "merged",
          validation_report: JSON.stringify(report),
          // Al crear, la identidad no existia cuando se abrio la propuesta: se
          // anota ahora para que quede trazable a que entidad dio lugar.
          ...(proposal.kind === "create_concept"
            ? { target_concept_id: merged.entityId }
            : {}),
          ...(proposal.kind === "create_relation"
            ? { target_relation_id: merged.entityId }
            : {}),
        })
        .where("id", "=", proposalId)
        .execute();

      return { blocked: false as const, merged: { ...merged, eventSeq } };
    }),
  );

  if (outcome.blocked) {
    await persistReport(database, proposalId, outcome.report);
    throw new ValidationBlockedError(
      "La validacion volvio a fallar al fusionar: el grafo cambio desde que se aprobo " +
        "la propuesta. Revisa el informe y actualiza el payload.",
      { report: outcome.report },
    );
  }

  return {
    proposal: await getProposalDetail(proposalId, actor, database),
    merged: outcome.merged,
  };
}

/** Convierte los errores de integridad de Postgres en AppError antes de propagarlos. */
async function runTranslatingDbErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const translated = translateDatabaseError(error);
    if (translated !== null) throw translated;
    throw error;
  }
}

async function persistReport(
  database: Kysely<Database>,
  proposalId: string,
  report: ValidationReport,
): Promise<void> {
  await database
    .updateTable("proposal")
    .set({ validation_report: JSON.stringify(report) })
    .where("id", "=", proposalId)
    .execute();
}

async function resolveDomain(
  trx: Transaction<Database>,
  proposal: ProposalRow,
): Promise<string> {
  if (isConceptKind(proposal.kind)) {
    return resolveConceptProposalDomain(trx, proposal as ConceptProposalForMerge);
  }
  if (isRelationKind(proposal.kind)) {
    return resolveRelationProposalDomain(trx, proposal as RelationProposalForMerge);
  }
  throw new ConflictError(
    `Las propuestas de tipo "${proposal.kind}" no se pueden fusionar todavia.`,
    { kind: proposal.kind },
  );
}

async function writeToGraph(
  trx: Transaction<Database>,
  proposal: ProposalRow,
): Promise<Omit<MergeOutcome, "eventSeq">> {
  if (isConceptKind(proposal.kind)) {
    const merged = await mergeConcept(trx, proposal as ConceptProposalForMerge);
    return {
      entityType: "concept",
      entityId: merged.conceptId,
      label: merged.slug,
      fromVersionId: merged.fromVersionId,
      toVersionId: merged.toVersionId,
      versionNum: merged.versionNum,
      status: merged.status,
      concept: { slug: merged.slug },
    };
  }

  if (isRelationKind(proposal.kind)) {
    const merged = await mergeRelation(trx, proposal as RelationProposalForMerge);
    return {
      entityType: "relation",
      entityId: merged.relationId,
      label: `${merged.sourceSlug} -${merged.relationType}-> ${merged.targetSlug}`,
      fromVersionId: merged.fromVersionId,
      toVersionId: merged.toVersionId,
      versionNum: merged.versionNum,
      status: merged.status,
      relation: {
        sourceSlug: merged.sourceSlug,
        relationType: merged.relationType,
        targetSlug: merged.targetSlug,
      },
    };
  }

  throw new ConflictError(
    `Las propuestas de tipo "${proposal.kind}" no se pueden fusionar todavia.`,
    { kind: proposal.kind },
  );
}
