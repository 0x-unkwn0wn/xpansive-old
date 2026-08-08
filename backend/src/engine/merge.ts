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
 *  3. Bloquea el GRAFO antes de leer nada de el. Eso da event_seq denso,
 *     version_num sin colisiones y una revalidacion que ve un grafo estable.
 *     Antes se bloqueaban los dominios afectados; con conceptos globales no hay
 *     particion posible y el lock es uno solo (ver locks.ts).
 *  4. REVALIDA dentro de la transaccion. El informe guardado al aprobar solo
 *     informaba al revisor: entre aprobar y fusionar, otra propuesta pudo tomar
 *     el slug, deprecar un extremo o crear la misma arista.
 *  5. Delega la escritura en el merge especifico de la entidad.
 *  6. Anota un graph_event y cierra la propuesta como `merged`.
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
import { mergeConcept, type ConceptProposalForMerge } from "./conceptMerge.js";
import { appendGraphEvent } from "./graphEvent.js";
import { lockGraph } from "./locks.js";
import { getProposalDetail, type ProposalDetail } from "./proposals.js";
import { mergeRelation, type RelationProposalForMerge } from "./relationMerge.js";
import { mergePath, type PathProposalForMerge } from "./pathMerge.js";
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
  /**
   * Posicion de este merge en la historia del grafo. Vuelve a ser un solo numero
   * por merge: la 0012 habia tenido que devolver una lista porque una arista
   * cruzada dejaba un evento en cada dominio, con numeracion propia.
   */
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
  target_path_id: string | null;
  base_version_id: string | null;
  content_locale: "es" | "en";
}

function isRelationKind(kind: ProposalKind): boolean {
  return kind.endsWith("_relation");
}

function isConceptKind(kind: ProposalKind): boolean {
  return kind.endsWith("_concept");
}
function isPathKind(kind: ProposalKind): boolean { return kind.endsWith("_path"); }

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
          "target_path_id",
          "base_version_id",
          "content_locale",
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

      await lockGraph(trx);

      const currentBase = await currentTargetVersionId(trx, proposal);
      if (proposal.base_version_id !== null && currentBase !== proposal.base_version_id) {
        throw new ConflictError(
          "La propuesta esta obsoleta: la entidad cambio desde que el autor preparo el cambio.",
          { baseVersionId: proposal.base_version_id, currentVersionId: currentBase },
        );
      }

      const report = await runRules(trx, {
        id: proposal.id,
        kind: proposal.kind,
        authorId: proposal.author_id,
        targetConceptId: proposal.target_concept_id,
        targetRelationId: proposal.target_relation_id,
        targetPathId: proposal.target_path_id,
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
          ...(proposal.kind === "create_path" ? { target_path_id: merged.entityId } : {}),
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

async function currentTargetVersionId(trx: Transaction<Database>, proposal: ProposalRow): Promise<string | null> {
  if (proposal.target_concept_id) return (await trx.selectFrom("concept_head").select("current_version_id").where("concept_id", "=", proposal.target_concept_id).executeTakeFirst())?.current_version_id ?? null;
  if (proposal.target_relation_id) return (await trx.selectFrom("relation_head").select("current_version_id").where("relation_id", "=", proposal.target_relation_id).executeTakeFirst())?.current_version_id ?? null;
  if (proposal.target_path_id) return (await trx.selectFrom("learning_path_head").select("current_version_id").where("path_id", "=", proposal.target_path_id).executeTakeFirst())?.current_version_id ?? null;
  return null;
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

async function writeToGraph(
  trx: Transaction<Database>,
  proposal: ProposalRow,
): Promise<Omit<MergeOutcome, "eventSeq" | "events">> {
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

  if (isPathKind(proposal.kind)) {
    const merged = await mergePath(trx, proposal as PathProposalForMerge);
    return { entityType: "learning_path", entityId: merged.pathId, label: merged.slug,
      fromVersionId: merged.fromVersionId, toVersionId: merged.versionId,
      versionNum: merged.versionNum, status: merged.status };
  }

  throw new ConflictError(
    `Las propuestas de tipo "${proposal.kind}" no se pueden fusionar todavia.`,
    { kind: proposal.kind },
  );
}
