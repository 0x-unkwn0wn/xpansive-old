/**
 * Merge de propuestas de relacion.
 *
 * Mismas invariantes que el de conceptos: nunca se hace UPDATE de una
 * relation_version, cada merge deja un graph_event, se revalida dentro de la
 * transaccion con el dominio bloqueado, y la evidencia se arrastra.
 *
 * Particularidad de las relaciones: `relation` no tiene domain_id. El dominio se
 * deriva de los conceptos de sus extremos, que el trigger check_relation_domain
 * garantiza que coinciden.
 */
import type { Transaction } from "kysely";
import type { Database, EntityStatus } from "../db/schema.js";
import { ConflictError } from "../lib/errors.js";
import { getDomainByCode, findConceptBySlug } from "./concepts.js";
import { attachEvidence, carryForwardEvidence } from "./evidence.js";
import { lockHead, moveHead, supersedeVersion } from "./versionTransition.js";
import {
  parseCreateRelationPayload,
  parseDeprecateRelationPayload,
  parseEditRelationPayload,
} from "./relationPayload.js";
import { findRelationTypeByCode, getCurrentRelationVersion } from "./relations.js";

export interface MergedRelation {
  relationId: string;
  /** Trio legible de la version resultante, para la respuesta de la API. */
  sourceSlug: string;
  targetSlug: string;
  relationType: string;
  fromVersionId: string | null;
  toVersionId: string;
  versionNum: number;
  status: EntityStatus;
}

export interface RelationProposalForMerge {
  id: string;
  kind: string;
  author_id: string;
  payload: unknown;
  target_relation_id: string | null;
}

/** El dominio sale del payload al crear, y de los extremos de la relacion al editar. */
export async function resolveRelationProposalDomain(
  trx: Transaction<Database>,
  proposal: RelationProposalForMerge,
): Promise<string> {
  if (proposal.kind === "create_relation") {
    const payload = parseCreateRelationPayload(proposal.payload);
    const domain = await getDomainByCode(trx, payload.domain);
    return domain.id;
  }

  if (proposal.target_relation_id === null) {
    throw new ConflictError(
      "La propuesta no indica sobre que relacion actua (target_relation_id vacio).",
    );
  }

  const current = await getCurrentRelationVersion(trx, proposal.target_relation_id);
  if (current === undefined) {
    throw new ConflictError("La relacion objetivo no existe o no tiene version vigente.");
  }
  return current.domainId;
}

/**
 * Comprueba que ninguna otra relacion vigente afirme ya el mismo trio.
 *
 * `uniq_published_relation` es la ultima linea de defensa; esto lo detecta antes
 * para dar un mensaje legible. Desde que existe el estado `superseded`, el indice
 * solo ve las versiones VIGENTES, asi que aqui solo puede aparecer un duplicado
 * de verdad: otra relacion que afirma lo mismo ahora mismo.
 *
 * En la practica es inalcanzable por el camino normal: `relation_not_duplicated`
 * hace esta misma comprobacion al proponer y la revalidacion del merge corta
 * antes, con un 422 que ademas lleva el informe. Se conserva como ultima linea
 * del motor, por si alguien llega hasta aqui sin pasar por las reglas.
 */
async function assertTripleAvailable(
  trx: Transaction<Database>,
  triple: { sourceId: string; targetId: string; typeId: string },
): Promise<void> {
  const holder = await trx
    .selectFrom("relation_version as rv")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
    .select([
      "rv.relation_id as relationId",
      "sc.slug as sourceSlug",
      "tc.slug as targetSlug",
      "rt.code as typeCode",
    ])
    .where("rv.source_concept_id", "=", triple.sourceId)
    .where("rv.target_concept_id", "=", triple.targetId)
    .where("rv.relation_type_id", "=", triple.typeId)
    .where("rv.status", "=", "published")
    .executeTakeFirst();

  if (holder === undefined) return;

  throw new ConflictError(
    `Ya existe una relacion publicada "${holder.sourceSlug} ${holder.typeCode} ` +
      `${holder.targetSlug}". Cada afirmacion existe una sola vez en el grafo.`,
    {
      rule: "duplicate_relation",
      conflictingRelationId: holder.relationId,
    },
  );
}

export async function mergeRelation(
  trx: Transaction<Database>,
  proposal: RelationProposalForMerge,
): Promise<MergedRelation> {
  switch (proposal.kind) {
    case "create_relation":
      return mergeCreateRelation(trx, proposal);
    case "edit_relation":
      return mergeEditRelation(trx, proposal);
    case "deprecate_relation":
      return mergeDeprecateRelation(trx, proposal);
    default:
      throw new ConflictError(`Tipo de propuesta de relacion no soportado: ${proposal.kind}.`);
  }
}

async function mergeCreateRelation(
  trx: Transaction<Database>,
  proposal: RelationProposalForMerge,
): Promise<MergedRelation> {
  const payload = parseCreateRelationPayload(proposal.payload);
  const domain = await getDomainByCode(trx, payload.domain);

  const [source, target, type] = await Promise.all([
    findConceptBySlug(trx, domain.id, payload.sourceSlug),
    findConceptBySlug(trx, domain.id, payload.targetSlug),
    findRelationTypeByCode(trx, domain.id, payload.relationType),
  ]);

  if (source === undefined) {
    throw new ConflictError(`El concepto origen "${payload.sourceSlug}" no existe.`);
  }
  if (target === undefined) {
    throw new ConflictError(`El concepto destino "${payload.targetSlug}" no existe.`);
  }
  if (type === undefined) {
    throw new ConflictError(
      `El tipo de relacion "${payload.relationType}" no existe en este dominio.`,
    );
  }

  await assertTripleAvailable(trx, {
    sourceId: source.id,
    targetId: target.id,
    typeId: type.id,
  });

  const relation = await trx
    .insertInto("relation")
    .defaultValues()
    .returning("id")
    .executeTakeFirstOrThrow();

  const version = await trx
    .insertInto("relation_version")
    .values({
      relation_id: relation.id,
      version_num: 1,
      source_concept_id: source.id,
      target_concept_id: target.id,
      relation_type_id: type.id,
      status: "published",
      // El credito es del contribuidor que la propuso, no de quien fusiona.
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await trx
    .insertInto("relation_head")
    .values({ relation_id: relation.id, current_version_id: version.id })
    .execute();

  await attachEvidence(trx, "relation", version.id, payload.evidence);

  return {
    relationId: relation.id,
    sourceSlug: payload.sourceSlug,
    targetSlug: payload.targetSlug,
    relationType: payload.relationType,
    fromVersionId: null,
    toVersionId: version.id,
    versionNum: 1,
    status: "published",
  };
}

async function mergeEditRelation(
  trx: Transaction<Database>,
  proposal: RelationProposalForMerge,
): Promise<MergedRelation> {
  const payload = parseEditRelationPayload(proposal.payload);
  const current = await requireCurrentRelation(trx, proposal);
  await lockHead(trx, "relation", current.relationId);

  let relationTypeId = current.relationTypeId;
  if (payload.relationType !== undefined) {
    const type = await findRelationTypeByCode(trx, current.domainId, payload.relationType);
    if (type === undefined) {
      throw new ConflictError(
        `El tipo de relacion "${payload.relationType}" no existe en este dominio.`,
      );
    }
    relationTypeId = type.id;
  }

  // Se supersede ANTES de comprobar el trio: al dejar de estar publicada, la
  // version vigente libera su hueco en uniq_published_relation. Es lo que hace
  // posible anadir solo una fuente, o volver a un tipo ya usado antes.
  await supersedeVersion(trx, "relation", current.versionId);

  await assertTripleAvailable(trx, {
    sourceId: current.sourceConceptId,
    targetId: current.targetConceptId,
    typeId: relationTypeId,
  });

  const version = await trx
    .insertInto("relation_version")
    .values({
      relation_id: current.relationId,
      version_num: current.versionNum + 1,
      // Los extremos se arrastran siempre: no son editables.
      source_concept_id: current.sourceConceptId,
      target_concept_id: current.targetConceptId,
      relation_type_id: relationTypeId,
      status: "published",
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await moveHead(trx, "relation", current.relationId, version.id);
  await carryForwardEvidence(trx, "relation", current.versionId, version.id);
  await attachEvidence(trx, "relation", version.id, payload.evidence);

  const labels = await describeVersion(trx, version.id);
  return {
    relationId: current.relationId,
    ...labels,
    fromVersionId: current.versionId,
    toVersionId: version.id,
    versionNum: current.versionNum + 1,
    status: "published",
  };
}

async function mergeDeprecateRelation(
  trx: Transaction<Database>,
  proposal: RelationProposalForMerge,
): Promise<MergedRelation> {
  // El motivo queda en el payload de la propuesta como auditoria; la version
  // nueva es identica salvo el estado.
  parseDeprecateRelationPayload(proposal.payload);
  const current = await requireCurrentRelation(trx, proposal);
  await lockHead(trx, "relation", current.relationId);
  await supersedeVersion(trx, "relation", current.versionId);

  const version = await trx
    .insertInto("relation_version")
    .values({
      relation_id: current.relationId,
      version_num: current.versionNum + 1,
      source_concept_id: current.sourceConceptId,
      target_concept_id: current.targetConceptId,
      relation_type_id: current.relationTypeId,
      status: "deprecated",
      created_by: proposal.author_id,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await moveHead(trx, "relation", current.relationId, version.id);
  await carryForwardEvidence(trx, "relation", current.versionId, version.id);

  const labels = await describeVersion(trx, version.id);
  return {
    relationId: current.relationId,
    ...labels,
    fromVersionId: current.versionId,
    toVersionId: version.id,
    versionNum: current.versionNum + 1,
    status: "deprecated",
  };
}

async function requireCurrentRelation(
  trx: Transaction<Database>,
  proposal: RelationProposalForMerge,
): Promise<NonNullable<Awaited<ReturnType<typeof getCurrentRelationVersion>>>> {
  if (proposal.target_relation_id === null) {
    throw new ConflictError("La propuesta no indica sobre que relacion actua.");
  }
  const current = await getCurrentRelationVersion(trx, proposal.target_relation_id);
  if (current === undefined) {
    throw new ConflictError("La relacion objetivo no tiene version vigente.");
  }
  return current;
}


/** Trio legible de una version, para poder devolverlo en la respuesta. */
async function describeVersion(
  trx: Transaction<Database>,
  versionId: string,
): Promise<{ sourceSlug: string; targetSlug: string; relationType: string }> {
  const row = await trx
    .selectFrom("relation_version as rv")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
    .select([
      "sc.slug as sourceSlug",
      "tc.slug as targetSlug",
      "rt.code as relationType",
    ])
    .where("rv.id", "=", versionId)
    .executeTakeFirstOrThrow();
  return row;
}
