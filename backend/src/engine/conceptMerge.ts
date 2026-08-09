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
import { putMarkdown } from "../content/contentStore.js";
import { ConflictError } from "../lib/errors.js";
import { findConceptKindByCode, getCurrentVersion } from "./concepts.js";
import { getKnowledgeSpaceByCode } from "./knowledgeSpaces.js";
import {
  parseCreateConceptPayload,
  parseDeprecateConceptPayload,
  parseEditConceptPayload,
} from "./conceptPayload.js";
import { attachEvidence, carryForwardEvidence } from "./evidence.js";
import { lockHead, moveHead, supersedeVersion } from "./versionTransition.js";
import { rememberGlossaryTerm } from "../translation/glossary.js";
import { enqueueTranslation } from "../translation/jobs.js";
import { rememberTranslation } from "../translation/memory.js";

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
  content_locale: "es" | "en";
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

async function mergeCreate(
  trx: Transaction<Database>,
  proposal: ConceptProposalForMerge,
): Promise<MergedConcept> {
  const payload = parseCreateConceptPayload(proposal.payload);
  const space = await getKnowledgeSpaceByCode(trx, payload.knowledgeSpace);

  const kind = await findConceptKindByCode(trx, payload.kind);
  if (kind === undefined) {
    throw new ConflictError(`La clasificacion "${payload.kind}" no existe.`);
  }

  const concept = await trx
    .insertInto("concept")
    .values({ slug: payload.slug, knowledge_space_id: space.id })
    .returning("id")
    .executeTakeFirstOrThrow();

  const contentHash = payload.body === undefined ? null : await putMarkdown(trx, payload.body);

  const version = await trx
    .insertInto("concept_version")
    .values({
      concept_id: concept.id,
      version_num: 1,
      kind_id: kind.id,
      name: payload.name,
      aliases: payload.aliases,
      summary: payload.summary,
      body: null,
      content_hash: contentHash,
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
  await enqueueTranslation(trx, "concept", version.id);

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

  if (proposal.content_locale !== payload.locale) {
    throw new ConflictError("El locale de la propuesta no coincide con el locale de su payload.");
  }
  if (payload.locale !== "es") {
    const existing = await trx.selectFrom("concept_version_translation").selectAll()
      .where("concept_version_id", "=", current.versionId).where("locale", "=", payload.locale)
      .forUpdate().executeTakeFirst();
    const changedFields = (["name", "aliases", "summary", "body"] as const)
      .filter((field) => payload[field] !== undefined);
    const manualFields = [...new Set([...(existing?.manual_fields ?? []), ...changedFields])];
    await trx.insertInto("concept_version_translation").values({
      concept_version_id: current.versionId,
      locale: payload.locale,
      name: payload.name ?? existing?.name ?? current.name,
      aliases: payload.aliases ?? existing?.aliases ?? current.aliases,
      summary: payload.summary ?? existing?.summary ?? current.summary,
      body: payload.body ?? existing?.body ?? current.body,
      status: "manual",
      source_hash: existing?.source_hash ?? "legacy-source-unknown",
      translated_by: proposal.author_id,
      manually_edited: true,
      manual_fields: manualFields,
    }).onConflict((oc) => oc.columns(["concept_version_id", "locale"]).doUpdateSet({
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.aliases !== undefined ? { aliases: payload.aliases } : {}),
      ...(payload.summary !== undefined ? { summary: payload.summary } : {}),
      ...(payload.body !== undefined ? { body: payload.body } : {}),
      status: "manual", translated_by: proposal.author_id, manually_edited: true, manual_fields: manualFields, updated_at: new Date(),
    })).execute();
    if (payload.name !== undefined) {
      // Igual que en la correccion puntual del nombre: el par es inequivoco y
      // esta firmado, asi que se reutiliza. Los demas campos NO alimentan el
      // glosario — una frase entera convertida en regla global contamina.
      await rememberGlossaryTerm(trx, {
        sourceLocale: "es", targetLocale: payload.locale,
        sourceText: current.name, targetText: payload.name, updatedBy: proposal.author_id,
      });
      await rememberTranslation(trx, {
        sourceLocale: "es", targetLocale: payload.locale, field: "name",
        sourceText: current.name, targetText: payload.name,
        status: "manual", createdBy: proposal.author_id,
      });
    }
    return {
      conceptId: current.conceptId, slug: current.slug,
      fromVersionId: current.versionId, toVersionId: current.versionId,
      versionNum: current.versionNum, status: current.status,
    };
  }

  let kindId = current.kindId;
  if (payload.kind !== undefined) {
    const kind = await findConceptKindByCode(trx, payload.kind);
    if (kind === undefined) {
      throw new ConflictError(`La clasificacion "${payload.kind}" no existe.`);
    }
    kindId = kind.id;
  }

  // La version vigente deja de serlo ANTES de insertar la nueva: el indice
  // uniq_published_concept_version solo admite una publicada por concepto.
  await supersedeVersion(trx, "concept", current.versionId);

  const contentHash = payload.body === undefined
    ? current.contentHash
    : await putMarkdown(trx, payload.body);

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
      body: contentHash === null ? current.body : null,
      content_hash: contentHash,
      status: "published",
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await moveHead(trx, "concept", current.conceptId, version.id);
  await carryForwardEvidence(trx, "concept", current.versionId, version.id);
  await attachEvidence(trx, "concept", version.id, payload.evidence);
  const manualTranslations = await trx.selectFrom("concept_version_translation").selectAll()
    .where("concept_version_id", "=", current.versionId).where("manually_edited", "=", true).execute();
  for (const translation of manualTranslations) {
    await trx.insertInto("concept_version_translation").values({
      concept_version_id: version.id, locale: translation.locale, name: translation.name,
      aliases: translation.aliases, summary: translation.summary, body: translation.body,
      status: "needs_review", source_hash: translation.source_hash,
      translated_by: translation.translated_by, manually_edited: true,
      manual_fields: translation.manual_fields,
    }).execute();
  }
  await enqueueTranslation(trx, "concept", version.id);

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
      content_hash: current.contentHash,
      status: "deprecated",
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await moveHead(trx, "concept", current.conceptId, version.id);
  await carryForwardEvidence(trx, "concept", current.versionId, version.id);
  await enqueueTranslation(trx, "concept", version.id);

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

