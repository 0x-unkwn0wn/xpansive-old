/**
 * Ciclo de vida de las propuestas.
 *
 * Estados y quien los mueve:
 *
 *   open ──────────────► approved ──────► merged      (revisor aprueba, luego fusiona)
 *    │  ▲                   │
 *    │  │                   └──────────► (bloqueado si la revalidacion falla)
 *    │  └── changes_requested ◄── revisor pide cambios
 *    │           │
 *    │           └── el autor actualiza el payload ──► vuelve a open y revalida
 *    └──────────────────────► rejected                (revisor rechaza; terminal)
 *
 *   validating es transitorio: se escribe justo antes de correr las reglas y se
 *   sale de el al guardar el informe. Existe para que una validacion que reviente
 *   deje rastro en vez de aparentar que nunca se ejecuto.
 *
 * `open` significa "viva y esperando revision", pero ser revisable depende del
 * informe: con al menos un error la propuesta no pasa a revision humana. Eso se
 * deriva de validation_report en vez de inventar un estado extra, para que no
 * puedan contradecirse.
 */
import type { Kysely } from "kysely";
import { db as defaultDb } from "../db/client.js";
import type {
  Database,
  ProposalKind,
  ProposalStatus,
  ReviewDecision,
} from "../db/schema.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../lib/errors.js";
import { runRules } from "../validation/registry.js";
import type { ValidationReport } from "../validation/types.js";
import { findConceptBySlug, getCurrentVersion } from "./concepts.js";
import {
  parseCreateConceptPayload,
  parseDeprecateConceptPayload,
  parseEditConceptPayload,
} from "./conceptPayload.js";
import {
  parseCreateRelationPayload,
  parseDeprecateRelationPayload,
  parseEditRelationPayload,
} from "./relationPayload.js";
import {
  findPublishedRelationByTriple,
  getCurrentRelationVersion,
} from "./relations.js";
import type { CurrentUser } from "./users.js";
import { parsePathPayload } from "./pathPayload.js";
import { buildProposalPresentation, type ProposalDiff, type ProposalVersionState } from "./proposalDiff.js";

export const CONCEPT_PROPOSAL_KINDS = [
  "create_concept",
  "edit_concept",
  "deprecate_concept",
] as const satisfies readonly ProposalKind[];

export const RELATION_PROPOSAL_KINDS = [
  "create_relation",
  "edit_relation",
  "deprecate_relation",
] as const satisfies readonly ProposalKind[];
export const PATH_PROPOSAL_KINDS = ["create_path", "edit_path"] as const satisfies readonly ProposalKind[];

/**
 * Tipos que el MVP admite. Las propuestas de ruta (`create_path`, `edit_path`)
 * estan en el esquema pero fuera del alcance del MVP.
 */
export const SUPPORTED_PROPOSAL_KINDS = [
  ...CONCEPT_PROPOSAL_KINDS,
  ...RELATION_PROPOSAL_KINDS,
  ...PATH_PROPOSAL_KINDS,
] as const satisfies readonly ProposalKind[];

/** Estados desde los que el autor puede seguir tocando el payload. */
const AUTHOR_EDITABLE: readonly ProposalStatus[] = ["open", "changes_requested"];
const REBASEABLE: readonly ProposalStatus[] = ["open", "changes_requested", "approved"];

async function currentTargetVersionId(
  database: Kysely<Database>, proposal: ProposalRecord,
): Promise<string | null> {
  if (proposal.targetConceptId !== null) {
    return (await database.selectFrom("concept_head").select("current_version_id").where("concept_id", "=", proposal.targetConceptId).executeTakeFirst())?.current_version_id ?? null;
  }
  if (proposal.targetRelationId !== null) {
    return (await database.selectFrom("relation_head").select("current_version_id").where("relation_id", "=", proposal.targetRelationId).executeTakeFirst())?.current_version_id ?? null;
  }
  if (proposal.targetPathId !== null) {
    return (await database.selectFrom("learning_path_head").select("current_version_id").where("path_id", "=", proposal.targetPathId).executeTakeFirst())?.current_version_id ?? null;
  }
  return null;
}

export interface ProposalRecord {
  id: string;
  kind: ProposalKind;
  status: ProposalStatus;
  author: { id: string; username: string };
  payload: unknown;
  targetConceptId: string | null;
  targetRelationId: string | null;
  targetPathId: string | null;
  baseVersionId: string | null;
  contentLocale: "es" | "en";
  validationReport: ValidationReport | null;
  createdAt: string;
}

export interface ProposalDetail extends ProposalRecord {
  /** Slug del concepto objetivo, si la propuesta actua sobre uno existente. */
  targetConceptSlug: string | null;
  diff: ProposalDiff;
  versionState: ProposalVersionState;
  reviews: Array<{
    id: string;
    reviewer: { id: string; username: string };
    decision: ReviewDecision;
    comment: string | null;
    createdAt: string;
  }>;
  /** Que puede hacer el usuario que consulta, ya resuelto por el servidor. */
  canReview: boolean;
  canMerge: boolean;
  canEditPayload: boolean;
  canRebase: boolean;
}

interface ProposalRow {
  id: string;
  kind: ProposalKind;
  status: ProposalStatus;
  payload: unknown;
  target_concept_id: string | null;
  target_relation_id: string | null;
  target_path_id: string | null;
  base_version_id: string | null;
  content_locale: "es" | "en";
  validation_report: unknown;
  created_at: unknown;
  authorId: string;
  authorUsername: string;
}

function toProposalRecord(row: ProposalRow): ProposalRecord {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    author: { id: row.authorId, username: row.authorUsername },
    payload: row.payload,
    targetConceptId: row.target_concept_id,
    targetRelationId: row.target_relation_id,
    targetPathId: row.target_path_id,
    baseVersionId: row.base_version_id,
    contentLocale: row.content_locale,
    validationReport: (row.validation_report as ValidationReport | null) ?? null,
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

const PROPOSAL_COLUMNS = [
  "p.id as id",
  "p.kind as kind",
  "p.status as status",
  "p.payload as payload",
  "p.target_concept_id as target_concept_id",
  "p.target_relation_id as target_relation_id",
  "p.target_path_id as target_path_id",
  "p.base_version_id as base_version_id",
  "p.content_locale as content_locale",
  "p.validation_report as validation_report",
  "p.created_at as created_at",
  "u.id as authorId",
  "u.username as authorUsername",
] as const;

/**
 * Parseo del payload segun el tipo de propuesta. Lanza BadRequestError si la
 * forma no cuadra, asi que sirve tanto al crear como al revalidar.
 */
export function parseProposalPayload(kind: ProposalKind, payload: unknown): unknown {
  switch (kind) {
    case "create_concept":
      return parseCreateConceptPayload(payload);
    case "edit_concept":
      return parseEditConceptPayload(payload);
    case "deprecate_concept":
      return parseDeprecateConceptPayload(payload);
    case "create_relation":
      return parseCreateRelationPayload(payload);
    case "edit_relation":
      return parseEditRelationPayload(payload);
    case "deprecate_relation":
      return parseDeprecateRelationPayload(payload);
    case "create_path":
    case "edit_path":
      return parsePathPayload(payload);
    default:
      throw new BadRequestError(
        `El tipo de propuesta "${kind}" no esta soportado: las rutas de aprendizaje ` +
          `estan en el esquema pero fuera del alcance del MVP.`,
      );
  }
}

export interface CreateProposalInput {
  kind: ProposalKind;
  payload: unknown;
  contentLocale?: "es" | "en";
  /** Slug del concepto objetivo, para edit/deprecate de concepto. */
  targetSlug?: string | undefined;
  /** Id de la relacion objetivo, para edit/deprecate de relacion. */
  targetRelationId?: string | undefined;
  /** Slug de la ruta objetivo para edit_path. */
  targetPathSlug?: string | undefined;
  /**
   * Alternativa al id: el trio que identifica la relacion en lenguaje humano.
   * Una relacion no tiene slug, asi que "quic requires udp" suele ser mas comodo
   * que copiar un UUID.
   */
  targetTriple?:
    | { sourceSlug: string; relationType: string; targetSlug: string }
    | undefined;
}

export async function createProposal(
  actor: CurrentUser,
  input: CreateProposalInput,
  database: Kysely<Database> = defaultDb,
): Promise<ProposalDetail> {
  if (!(SUPPORTED_PROPOSAL_KINDS as readonly string[]).includes(input.kind)) {
    throw new BadRequestError(
      `Tipo de propuesta no admitido. Los soportados son: ${SUPPORTED_PROPOSAL_KINDS.join(", ")}.`,
      { received: input.kind },
    );
  }

  // Los llamadores internos historicos representan ediciones canonicas. La API
  // publica exige locale explicitamente antes de llegar aqui; esta normalizacion
  // conserva fixtures y migraciones sin volver ambiguas las escrituras HTTP.
  const normalizedPayload = input.kind === "edit_concept" && typeof input.payload === "object" && input.payload !== null && !("locale" in input.payload)
    ? { ...(input.payload as Record<string, unknown>), locale: input.contentLocale ?? "es" }
    : input.payload;
  parseProposalPayload(input.kind, normalizedPayload);

  const target = await resolveTarget(database, input);

  const inserted = await database
    .insertInto("proposal")
    .values({
      author_id: actor.id,
      kind: input.kind,
      payload: JSON.stringify(normalizedPayload),
      target_concept_id: target.conceptId,
      target_relation_id: target.relationId,
      target_path_id: target.pathId,
      base_version_id: target.baseVersionId,
      content_locale: input.contentLocale ?? "es",
      status: "open",
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await validateProposal(inserted.id, database);
  return getProposalDetail(inserted.id, actor, database);
}

/**
 * Resuelve sobre que entidad actua la propuesta.
 *
 * En las creaciones no hay objetivo: la identidad todavia no existe y se anota
 * al fusionar. Asi una propuesta rechazada no deja una identidad huerfana.
 */
async function resolveTarget(
  database: Kysely<Database>,
  input: CreateProposalInput,
): Promise<{ conceptId: string | null; relationId: string | null; pathId: string | null; baseVersionId: string | null }> {
  const none = { conceptId: null, relationId: null, pathId: null, baseVersionId: null };

  if (input.kind === "create_concept" || input.kind === "create_relation" || input.kind === "create_path") {
    return none;
  }

  if ((CONCEPT_PROPOSAL_KINDS as readonly string[]).includes(input.kind)) {
    if (input.targetSlug === undefined) {
      throw new BadRequestError(
        `Una propuesta "${input.kind}" necesita "targetSlug" para saber sobre que ` +
          `concepto actua.`,
      );
    }
    const concept = await findConceptBySlug(database, input.targetSlug);
    if (concept === undefined) {
      throw new NotFoundError(`No existe el concepto "${input.targetSlug}".`);
    }
    const current = await getCurrentVersion(database, concept.id);
    if (current === undefined) throw new NotFoundError(`El concepto "${input.targetSlug}" no tiene version vigente.`);
    return { conceptId: concept.id, relationId: null, pathId: null, baseVersionId: current.versionId };
  }

  if (input.kind === "edit_path") {
    if (input.targetPathSlug === undefined) throw new BadRequestError('Una propuesta "edit_path" necesita "targetPathSlug".');
    const path = await database.selectFrom("learning_path as p").innerJoin("learning_path_head as h", "h.path_id", "p.id").select(["p.id", "h.current_version_id as versionId"]).where("p.slug", "=", input.targetPathSlug).executeTakeFirst();
    if (path === undefined) throw new NotFoundError(`No existe la ruta "${input.targetPathSlug}".`);
    return { conceptId: null, relationId: null, pathId: path.id, baseVersionId: path.versionId };
  }

  // Propuesta de relacion: por id, o por el trio origen/tipo/destino.
  if (input.targetRelationId !== undefined) {
    const current = await getCurrentRelationVersion(database, input.targetRelationId);
    if (current === undefined) {
      throw new NotFoundError(
        `No existe la relacion ${input.targetRelationId} o no tiene version vigente.`,
      );
    }
    return { conceptId: null, relationId: current.relationId, pathId: null, baseVersionId: current.versionId };
  }

  if (input.targetTriple !== undefined) {
    const found = await findPublishedRelationByTriple(
      database,
      input.targetTriple.sourceSlug,
      input.targetTriple.relationType,
      input.targetTriple.targetSlug,
    );
    if (found === undefined) {
      const { sourceSlug, relationType, targetSlug } = input.targetTriple;
      throw new NotFoundError(
        `No existe una relacion vigente "${sourceSlug} ${relationType} ${targetSlug}".`,
      );
    }
    const current = await getCurrentRelationVersion(database, found.id);
    return { conceptId: null, relationId: found.id, pathId: null, baseVersionId: current!.versionId };
  }

  throw new BadRequestError(
    `Una propuesta "${input.kind}" necesita "targetRelationId", o bien "target" con ` +
      `sourceSlug, relationType y targetSlug.`,
  );
}

/**
 * Corre las reglas y guarda el informe. Idempotente: se puede llamar tantas
 * veces como se quiera y siempre refleja el estado del grafo en ese momento.
 *
 * No cambia el estado de la propuesta mas alla de salir de `validating`: que una
 * propuesta pueda avanzar se decide leyendo el informe, no moviendola de estado.
 */
export async function validateProposal(
  proposalId: string,
  database: Kysely<Database> = defaultDb,
): Promise<ValidationReport> {
  const proposal = await database
    .selectFrom("proposal")
    .select([
      "id",
      "kind",
      "author_id",
      "payload",
      "target_concept_id",
      "target_relation_id",
      "target_path_id",
      "base_version_id",
      "status",
    ])
    .where("id", "=", proposalId)
    .executeTakeFirst();

  if (proposal === undefined) {
    throw new NotFoundError(`No existe la propuesta ${proposalId}.`);
  }

  const wasStatus = proposal.status;
  if (wasStatus === "merged" || wasStatus === "rejected") {
    throw new ConflictError(
      `La propuesta esta en estado "${wasStatus}": ya no se revalida.`,
    );
  }

  await database
    .updateTable("proposal")
    .set({ status: "validating" })
    .where("id", "=", proposalId)
    .execute();

  let report: ValidationReport;
  try {
    report = await runRules(database, {
      id: proposal.id,
      kind: proposal.kind,
      authorId: proposal.author_id,
      targetConceptId: proposal.target_concept_id,
      targetRelationId: proposal.target_relation_id,
      targetPathId: proposal.target_path_id,
      payload: proposal.payload,
    });
  } catch (error) {
    // El registro ya aisla los fallos de cada regla; si aun asi revienta, la
    // propuesta no puede quedarse en `validating` para siempre.
    await database
      .updateTable("proposal")
      .set({ status: wasStatus })
      .where("id", "=", proposalId)
      .execute();
    throw error;
  }

  await database
    .updateTable("proposal")
    .set({ validation_report: JSON.stringify(report), status: wasStatus })
    .where("id", "=", proposalId)
    .execute();

  return report;
}

export async function updateProposalPayload(
  proposalId: string,
  actor: CurrentUser,
  payload: unknown,
  database: Kysely<Database> = defaultDb,
): Promise<ProposalDetail> {
  const proposal = await requireProposal(proposalId, database);

  if (proposal.author.id !== actor.id && actor.role !== "admin") {
    throw new ForbiddenError(
      "Solo el autor de la propuesta (o un admin) puede cambiar su payload.",
    );
  }
  if (!AUTHOR_EDITABLE.includes(proposal.status)) {
    throw new ConflictError(
      `Una propuesta en estado "${proposal.status}" ya no admite cambios en el payload.`,
      { status: proposal.status, editableFrom: AUTHOR_EDITABLE },
    );
  }

  parseProposalPayload(proposal.kind, payload);
  if (proposal.kind === "edit_concept") {
    const parsed = parseEditConceptPayload(payload);
    if (parsed.locale !== proposal.contentLocale) {
      throw new ConflictError("El locale del payload no puede cambiar respecto al de la propuesta.");
    }
  }
  const refreshedBase = await currentTargetVersionId(database, proposal);

  await database
    .updateTable("proposal")
    // Vuelve a `open`: si un revisor habia pedido cambios, el autor ya respondio.
    .set({ payload: JSON.stringify(payload), status: "open", base_version_id: refreshedBase })
    .where("id", "=", proposalId)
    .execute();

  await validateProposal(proposalId, database);
  return getProposalDetail(proposalId, actor, database);
}

/** Reaplica el mismo payload sobre el head actual; es una decision explicita del autor. */
export async function rebaseProposal(
  proposalId: string, actor: CurrentUser, database: Kysely<Database> = defaultDb,
): Promise<ProposalDetail> {
  const proposal = await requireProposal(proposalId, database);
  if (proposal.author.id !== actor.id && actor.role !== "admin") throw new ForbiddenError("Solo el autor (o un admin) puede actualizar la base.");
  if (!REBASEABLE.includes(proposal.status)) throw new ConflictError(`Una propuesta en estado "${proposal.status}" no se puede rebasar.`);
  const base = await currentTargetVersionId(database, proposal);
  if (proposal.baseVersionId === null || base === null) throw new ConflictError("Esta propuesta no tiene una version objetivo que actualizar.");
  await database.updateTable("proposal").set({ base_version_id: base, status: "open" }).where("id", "=", proposalId).execute();
  await validateProposal(proposalId, database);
  return getProposalDetail(proposalId, actor, database);
}

export interface ListProposalsOptions {
  status?: ProposalStatus | undefined;
  kind?: ProposalKind | undefined;
  authorUsername?: string | undefined;
  /** Filtra por el concepto objetivo (slug), util desde la vista de un concepto. */
  targetConceptId?: string | undefined;
  limit: number;
  offset: number;
}

export async function listProposals(
  options: ListProposalsOptions,
  database: Kysely<Database> = defaultDb,
): Promise<{ total: number; items: ProposalRecord[] }> {
  const base = database
    .selectFrom("proposal as p")
    .innerJoin("app_user as u", "u.id", "p.author_id")
    .$if(options.status !== undefined, (qb) => qb.where("p.status", "=", options.status!))
    .$if(options.kind !== undefined, (qb) => qb.where("p.kind", "=", options.kind!))
    .$if(options.authorUsername !== undefined, (qb) =>
      qb.where("u.username", "=", options.authorUsername!),
    )
    .$if(options.targetConceptId !== undefined, (qb) =>
      qb.where("p.target_concept_id", "=", options.targetConceptId!),
    );

  const { total } = await base
    .select((eb) => eb.fn.countAll<number>().as("total"))
    .executeTakeFirstOrThrow();

  const rows = await base
    .select(PROPOSAL_COLUMNS)
    .orderBy("p.created_at", "desc")
    .limit(options.limit)
    .offset(options.offset)
    .execute();

  return { total: Number(total), items: rows.map(toProposalRecord) };
}

async function requireProposal(
  proposalId: string,
  database: Kysely<Database>,
): Promise<ProposalRecord> {
  const row = await database
    .selectFrom("proposal as p")
    .innerJoin("app_user as u", "u.id", "p.author_id")
    .select(PROPOSAL_COLUMNS)
    .where("p.id", "=", proposalId)
    .executeTakeFirst();

  if (row === undefined) {
    throw new NotFoundError(`No existe la propuesta ${proposalId}.`);
  }
  return toProposalRecord(row);
}

/** true si el informe permite que la propuesta avance a revision humana. */
export function reportAllowsProgress(report: ValidationReport | null): boolean {
  // Sin informe no se avanza: significa que la validacion no ha corrido.
  return report !== null && report.errorCount === 0;
}

export async function getProposalDetail(
  proposalId: string,
  actor: CurrentUser | null,
  database: Kysely<Database> = defaultDb,
): Promise<ProposalDetail> {
  const proposal = await requireProposal(proposalId, database);

  const [reviews, target, presentation] = await Promise.all([
    database
      .selectFrom("review as r")
      .innerJoin("app_user as u", "u.id", "r.reviewer_id")
      .select([
        "r.id as id",
        "r.decision as decision",
        "r.comment as comment",
        "r.created_at as createdAt",
        "u.id as reviewerId",
        "u.username as reviewerUsername",
      ])
      .where("r.proposal_id", "=", proposalId)
      .orderBy("r.created_at", "asc")
      .execute(),
    proposal.targetConceptId === null
      ? Promise.resolve(undefined)
      : database
          .selectFrom("concept")
          .select("slug")
          .where("id", "=", proposal.targetConceptId)
          .executeTakeFirst(),
    buildProposalPresentation(database, proposal),
  ]);

  const isReviewer = actor !== null && (actor.role === "reviewer" || actor.role === "admin");
  const isAuthor = actor !== null && actor.id === proposal.author.id;
  const validated = reportAllowsProgress(proposal.validationReport);

  return {
    ...proposal,
    targetConceptSlug: target?.slug ?? null,
    diff: presentation.diff,
    versionState: presentation.versionState,
    reviews: reviews.map((row) => ({
      id: row.id,
      reviewer: { id: row.reviewerId, username: row.reviewerUsername },
      decision: row.decision,
      comment: row.comment,
      createdAt: new Date(row.createdAt as unknown as string).toISOString(),
    })),
    canReview:
      isReviewer &&
      !isAuthor &&
      validated &&
      !presentation.versionState.isStale &&
      (proposal.status === "open" || proposal.status === "changes_requested"),
    canMerge: isReviewer && !isAuthor && validated && !presentation.versionState.isStale && proposal.status === "approved",
    canEditPayload:
      (isAuthor || actor?.role === "admin") && AUTHOR_EDITABLE.includes(proposal.status),
    canRebase:
      (isAuthor || actor?.role === "admin") && presentation.versionState.isStale && REBASEABLE.includes(proposal.status),
  };
}
