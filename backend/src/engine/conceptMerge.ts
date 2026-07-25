/**
 * Merge de propuestas de concepto.
 *
 * Solo la parte especifica de conceptos: el esqueleto compartido (bloqueo,
 * revalidacion, evento, estado de la propuesta) vive en merge.ts.
 *
 * Invariantes que sostiene:
 *  - Nunca se hace UPDATE sobre una concept_version. Las versiones son historia
 *    inmutable; un cambio crea la siguiente y mueve concept_head.
 *  - Una version es una instantanea completa, no un diff: los campos que la
 *    propuesta no toca se arrastran de la version vigente.
 *  - La evidencia se arrastra. La tabla la ata a UNA version, asi que sin
 *    arrastrarla cada edicion perderia las fuentes.
 */
import type { Transaction } from "kysely";
import type { Database, EntityStatus } from "../db/schema.js";
import { ConflictError } from "../lib/errors.js";
import { findConceptKindByCode, getCurrentVersion, getDomainByCode } from "./concepts.js";
import {
  parseCreateConceptPayload,
  parseDeprecateConceptPayload,
  parseEditConceptPayload,
} from "./conceptPayload.js";
import { attachEvidence, carryForwardEvidence } from "./evidence.js";
import { lockHead, moveHead, supersedeVersion } from "./versionTransition.js";

export interface MergedConcept {
  conceptId: string;
  slug: string;
  fromVersionId: string | null;
  toVersionId: string;
  versionNum: number;
  status: EntityStatus;
}

export interface ConceptProposalForMerge {
  id: string;
  kind: string;
  author_id: string;
  payload: unknown;
  target_concept_id: string | null;
}

export async function mergeConcept(
  trx: Transaction<Database>,
  proposal: ConceptProposalForMerge,
): Promise<MergedConcept> {
  switch (proposal.kind) {
    case "create_concept":
      return mergeCreate(trx, proposal);
    case "edit_concept":
      return mergeEdit(trx, proposal);
    case "deprecate_concept":
      return mergeDeprecate(trx, proposal);
    default:
      throw new ConflictError(`Tipo de propuesta de concepto no soportado: ${proposal.kind}.`);
  }
}

/** El dominio sale del payload al crear, y del concepto objetivo al editar o deprecar. */
export async function resolveConceptProposalDomain(
  trx: Transaction<Database>,
  proposal: ConceptProposalForMerge,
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

async function mergeCreate(
  trx: Transaction<Database>,
  proposal: ConceptProposalForMerge,
): Promise<MergedConcept> {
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

  await attachEvidence(trx, "concept", version.id, payload.evidence);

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
  proposal: ConceptProposalForMerge,
): Promise<MergedConcept> {
  const payload = parseEditConceptPayload(proposal.payload);
  const current = await requireCurrent(trx, proposal);
  await lockHead(trx, "concept", current.conceptId);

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

  // La version vigente deja de serlo ANTES de insertar la nueva: el indice
  // uniq_published_concept_version solo admite una publicada por concepto.
  await supersedeVersion(trx, "concept", current.versionId);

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

  await moveHead(trx, "concept", current.conceptId, version.id);
  await carryForwardEvidence(trx, "concept", current.versionId, version.id);
  await attachEvidence(trx, "concept", version.id, payload.evidence);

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
  proposal: ConceptProposalForMerge,
): Promise<MergedConcept> {
  // El motivo vive en el payload de la propuesta, que queda como auditoria; la
  // version nueva solo cambia de estado.
  parseDeprecateConceptPayload(proposal.payload);
  const current = await requireCurrent(trx, proposal);
  await lockHead(trx, "concept", current.conceptId);
  await supersedeVersion(trx, "concept", current.versionId);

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

  await moveHead(trx, "concept", current.conceptId, version.id);
  await carryForwardEvidence(trx, "concept", current.versionId, version.id);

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
  proposal: ConceptProposalForMerge,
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

