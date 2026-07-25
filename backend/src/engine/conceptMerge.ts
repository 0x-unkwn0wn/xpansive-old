/**
 * Merge de propuestas de concepto: el unico sitio del backend que escribe sobre
 * el grafo publicado.
 *
 * Invariantes que este fichero sostiene:
 *  - Nunca se hace UPDATE sobre una concept_version. Las versiones son historia
 *    inmutable; un cambio crea la siguiente y mueve concept_head.
 *  - Todo merge deja exactamente un graph_event por entidad afectada.
 *  - Se revalida DENTRO de la transaccion, no se confia en el informe guardado
 *    al aprobar: entre la aprobacion y el merge el grafo pudo cambiar (otra
 *    propuesta pudo tomar el mismo slug, o deprecar el concepto objetivo).
 *  - La evidencia se arrastra a la version nueva. La tabla la ata a UNA version,
 *    asi que sin arrastrarla cada edicion perderia las fuentes.
 */
import type { Kysely, Transaction } from "kysely";
import { db as defaultDb } from "../db/client.js";
import type { Database, EntityStatus } from "../db/schema.js";
import { ConflictError, ValidationBlockedError } from "../lib/errors.js";
import { runRules } from "../validation/registry.js";
import { findConceptKindByCode, getCurrentVersion, getDomainByCode } from "./concepts.js";
import {
  parseCreateConceptPayload,
  parseDeprecateConceptPayload,
  parseEditConceptPayload,
  type EvidenceInput,
} from "./conceptPayload.js";
import { appendGraphEvent } from "./graphEvent.js";
import { lockDomain } from "./locks.js";
import { getProposalDetail, type ProposalDetail } from "./proposals.js";
import { assertCanReview, assertNotSelfReview, type CurrentUser } from "./users.js";

export interface MergeResult {
  proposal: ProposalDetail;
  conceptId: string;
  slug: string;
  fromVersionId: string | null;
  toVersionId: string;
  versionNum: number;
  status: EntityStatus;
  eventSeq: number;
}

export async function mergeConceptProposal(
  proposalId: string,
  actor: CurrentUser,
  database: Kysely<Database> = defaultDb,
): Promise<MergeResult> {
  assertCanReview(actor);

  const outcome = await database.transaction().execute(async (trx) => {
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

    if (proposal === undefined) {
      throw new ConflictError(`No existe la propuesta ${proposalId}.`);
    }

    assertNotSelfReview(actor, proposal.author_id);

    if (proposal.status !== "approved") {
      throw new ConflictError(
        `Solo se fusionan propuestas aprobadas. Esta esta en "${proposal.status}".`,
        { status: proposal.status },
      );
    }

    // El dominio se bloquea antes de leer cualquier estado del grafo: la
    // revalidacion, el calculo de version_num y el event_seq necesitan que nadie
    // mueva el dominio por debajo.
    const domainId = await resolveProposalDomain(trx, proposal);
    await lockDomain(trx, domainId);

    // Revalidacion con el grafo ya bloqueado. Es la comprobacion que de verdad
    // cuenta; la del momento de aprobar solo informaba al revisor.
    const report = await runRules(trx, {
      id: proposal.id,
      kind: proposal.kind,
      authorId: proposal.author_id,
      targetConceptId: proposal.target_concept_id,
      targetRelationId: proposal.target_relation_id,
      payload: proposal.payload,
    });

    // El informe se guarda incluso si bloquea: el autor tiene que poder ver por
    // que se cayo el merge. Se persiste aunque lancemos, porque el rollback lo
    // borraria: de ahi que se escriba y se relance fuera de la transaccion.
    if (!report.ok) {
      return {
        blocked: true as const,
        report,
      };
    }

    const merged =
      proposal.kind === "create_concept"
        ? await mergeCreate(trx, proposal)
        : proposal.kind === "edit_concept"
          ? await mergeEdit(trx, proposal)
          : await mergeDeprecate(trx, proposal);

    const eventSeq = await appendGraphEvent(trx, {
      domainId,
      proposalId: proposal.id,
      entityType: "concept",
      entityId: merged.conceptId,
      fromVersionId: merged.fromVersionId,
      toVersionId: merged.toVersionId,
    });

    await trx
      .updateTable("proposal")
      .set({
        status: "merged",
        validation_report: JSON.stringify(report),
        // En un create_concept la identidad no existia al abrir la propuesta:
        // se anota ahora para que quede trazable a que concepto dio lugar.
        ...(proposal.kind === "create_concept"
          ? { target_concept_id: merged.conceptId }
          : {}),
      })
      .where("id", "=", proposalId)
      .execute();

    return { blocked: false as const, merged, eventSeq };
  });

  if (outcome.blocked) {
    // Fuera de la transaccion abortada, para que el informe sobreviva.
    await database
      .updateTable("proposal")
      .set({ validation_report: JSON.stringify(outcome.report) })
      .where("id", "=", proposalId)
      .execute();

    throw new ValidationBlockedError(
      "La validacion volvio a fallar al fusionar: el grafo cambio desde que se aprobo " +
        "la propuesta. Revisa el informe y actualiza el payload.",
      { report: outcome.report },
    );
  }

  return {
    proposal: await getProposalDetail(proposalId, actor, database),
    ...outcome.merged,
    eventSeq: outcome.eventSeq,
  };
}

interface ProposalForMerge {
  id: string;
  kind: string;
  author_id: string;
  payload: unknown;
  target_concept_id: string | null;
}

/** El dominio sale del payload en las creaciones y del concepto objetivo en el resto. */
async function resolveProposalDomain(
  trx: Transaction<Database>,
  proposal: ProposalForMerge,
): Promise<string> {
  if (proposal.kind === "create_concept") {
    const payload = parseCreateConceptPayload(proposal.payload);
    const domain = await getDomainByCode(trx, payload.domain);
    return domain.id;
  }

  if (proposal.target_concept_id === null) {
    throw new ConflictError(
      "La propuesta no indica sobre que concepto actua (target_concept_id vacio).",
    );
  }

  const concept = await trx
    .selectFrom("concept")
    .select("domain_id")
    .where("id", "=", proposal.target_concept_id)
    .executeTakeFirst();

  if (concept === undefined) {
    throw new ConflictError("El concepto objetivo de la propuesta no existe.");
  }
  return concept.domain_id;
}

interface MergedVersion {
  conceptId: string;
  slug: string;
  fromVersionId: string | null;
  toVersionId: string;
  versionNum: number;
  status: EntityStatus;
}

async function mergeCreate(
  trx: Transaction<Database>,
  proposal: ProposalForMerge,
): Promise<MergedVersion> {
  const payload = parseCreateConceptPayload(proposal.payload);
  const domain = await getDomainByCode(trx, payload.domain);

  const kind = await findConceptKindByCode(trx, domain.id, payload.kind);
  if (kind === undefined) {
    throw new ConflictError(
      `La clasificacion "${payload.kind}" no existe en el dominio "${payload.domain}".`,
    );
  }

  const concept = await trx
    .insertInto("concept")
    .values({ domain_id: domain.id, slug: payload.slug })
    .returning("id")
    .executeTakeFirstOrThrow();

  const version = await trx
    .insertInto("concept_version")
    .values({
      concept_id: concept.id,
      version_num: 1,
      kind_id: kind.id,
      name: payload.name,
      aliases: payload.aliases,
      summary: payload.summary,
      body: payload.body ?? null,
      status: "published",
      // El autor de la version es quien la propuso, no quien la fusiona: el
      // credito del contenido es del contribuidor.
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await trx
    .insertInto("concept_head")
    .values({ concept_id: concept.id, current_version_id: version.id })
    .execute();

  await attachEvidence(trx, version.id, payload.evidence);

  return {
    conceptId: concept.id,
    slug: payload.slug,
    fromVersionId: null,
    toVersionId: version.id,
    versionNum: 1,
    status: "published",
  };
}

async function mergeEdit(
  trx: Transaction<Database>,
  proposal: ProposalForMerge,
): Promise<MergedVersion> {
  const payload = parseEditConceptPayload(proposal.payload);
  const current = await requireCurrent(trx, proposal);

  let kindId = current.kindId;
  if (payload.kind !== undefined) {
    const kind = await findConceptKindByCode(trx, current.domainId, payload.kind);
    if (kind === undefined) {
      throw new ConflictError(
        `La clasificacion "${payload.kind}" no existe en este dominio.`,
      );
    }
    kindId = kind.id;
  }

  const version = await trx
    .insertInto("concept_version")
    .values({
      concept_id: current.conceptId,
      version_num: current.versionNum + 1,
      kind_id: kindId,
      // Los campos ausentes se arrastran: una version es una instantanea
      // completa, no un diff.
      name: payload.name ?? current.name,
      aliases: payload.aliases ?? current.aliases,
      summary: payload.summary ?? current.summary,
      body: payload.body ?? current.body,
      status: "published",
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await moveHead(trx, current.conceptId, version.id);
  await carryForwardEvidence(trx, current.versionId, version.id);
  await attachEvidence(trx, version.id, payload.evidence);

  return {
    conceptId: current.conceptId,
    slug: current.slug,
    fromVersionId: current.versionId,
    toVersionId: version.id,
    versionNum: current.versionNum + 1,
    status: "published",
  };
}

async function mergeDeprecate(
  trx: Transaction<Database>,
  proposal: ProposalForMerge,
): Promise<MergedVersion> {
  // El motivo vive en el payload de la propuesta, que queda como auditoria; la
  // version nueva solo cambia de estado.
  parseDeprecateConceptPayload(proposal.payload);
  const current = await requireCurrent(trx, proposal);

  const version = await trx
    .insertInto("concept_version")
    .values({
      concept_id: current.conceptId,
      version_num: current.versionNum + 1,
      kind_id: current.kindId,
      name: current.name,
      aliases: current.aliases,
      summary: current.summary,
      body: current.body,
      status: "deprecated",
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await moveHead(trx, current.conceptId, version.id);
  await carryForwardEvidence(trx, current.versionId, version.id);

  return {
    conceptId: current.conceptId,
    slug: current.slug,
    fromVersionId: current.versionId,
    toVersionId: version.id,
    versionNum: current.versionNum + 1,
    status: "deprecated",
  };
}

async function requireCurrent(
  trx: Transaction<Database>,
  proposal: ProposalForMerge,
): Promise<NonNullable<Awaited<ReturnType<typeof getCurrentVersion>>>> {
  if (proposal.target_concept_id === null) {
    throw new ConflictError("La propuesta no indica sobre que concepto actua.");
  }
  const current = await getCurrentVersion(trx, proposal.target_concept_id);
  if (current === undefined) {
    throw new ConflictError("El concepto objetivo no tiene version vigente.");
  }
  return current;
}

async function moveHead(
  trx: Transaction<Database>,
  conceptId: string,
  versionId: string,
): Promise<void> {
  await trx
    .updateTable("concept_head")
    .set({ current_version_id: versionId })
    .where("concept_id", "=", conceptId)
    .execute();
}

/**
 * Copia los vinculos de evidencia de una version a la siguiente. La tabla
 * evidence ata cada fila a UNA version (su CHECK lo obliga), asi que sin esto
 * cada edicion dejaria la version nueva sin fuentes.
 */
async function carryForwardEvidence(
  trx: Transaction<Database>,
  fromVersionId: string,
  toVersionId: string,
): Promise<void> {
  const inherited = await trx
    .selectFrom("evidence")
    .select(["source_id", "note"])
    .where("concept_version_id", "=", fromVersionId)
    .execute();

  if (inherited.length === 0) return;

  await trx
    .insertInto("evidence")
    .values(
      inherited.map((row) => ({
        source_id: row.source_id,
        concept_version_id: toVersionId,
        relation_version_id: null,
        note: row.note,
      })),
    )
    .execute();
}

/**
 * Crea las fuentes nuevas declaradas en el payload y vincula todas como
 * evidencia de la version. Las fuentes se materializan aqui, al fusionar, no al
 * abrir la propuesta: una propuesta rechazada no debe dejar filas sueltas.
 */
async function attachEvidence(
  trx: Transaction<Database>,
  conceptVersionId: string,
  evidence: readonly EvidenceInput[],
): Promise<void> {
  if (evidence.length === 0) return;

  const rows: Array<{
    source_id: string;
    concept_version_id: string;
    relation_version_id: null;
    note: string | null;
  }> = [];

  for (const entry of evidence) {
    let sourceId: string;

    if (entry.kind === "existing") {
      sourceId = entry.sourceId;
    } else {
      // Reutiliza una fuente identica ya registrada en vez de duplicarla: dos
      // contribuidores citando la misma RFC no deberian crear dos filas.
      const existing = await trx
        .selectFrom("source")
        .select("id")
        .where("title", "=", entry.source.title)
        .where("source_type", "=", entry.source.sourceType)
        .executeTakeFirst();

      if (existing !== undefined) {
        sourceId = existing.id;
      } else {
        const created = await trx
          .insertInto("source")
          .values({
            title: entry.source.title,
            url: entry.source.url ?? null,
            citation: entry.source.citation ?? null,
            source_type: entry.source.sourceType,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        sourceId = created.id;
      }
    }

    // Sin duplicar el mismo par (version, fuente) dentro de una misma propuesta.
    if (rows.some((row) => row.source_id === sourceId)) continue;

    rows.push({
      source_id: sourceId,
      concept_version_id: conceptVersionId,
      relation_version_id: null,
      note: entry.note ?? null,
    });
  }

  // Puede haber colision con la evidencia arrastrada de la version anterior.
  const already = await trx
    .selectFrom("evidence")
    .select("source_id")
    .where("concept_version_id", "=", conceptVersionId)
    .execute();
  const alreadyIds = new Set(already.map((row) => row.source_id));

  const fresh = rows.filter((row) => !alreadyIds.has(row.source_id));
  if (fresh.length === 0) return;

  await trx.insertInto("evidence").values(fresh).execute();
}
