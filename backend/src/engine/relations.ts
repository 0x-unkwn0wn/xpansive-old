/**
 * Lectura del grafo de relaciones.
 *
 * Igual que con los conceptos: el estado vigente se lee siempre por
 * relation_head -> relation_version, nunca por proposal.payload.
 *
 * `relation` no tiene domain_id: el dominio de una relacion se deriva de sus
 * conceptos, y el trigger check_relation_domain garantiza que ambos extremos
 * coinciden. De ahi que todas las consultas de aqui filtren por el dominio del
 * concepto origen.
 */
import type { Kysely } from "kysely";
import { NotFoundError } from "../lib/errors.js";
import type { Cardinality, Database, EntityStatus } from "../db/schema.js";
import type { SourceRef } from "./concepts.js";

export interface RelationTypeRef {
  id: string;
  code: string;
  label: string;
  inverseCode: string | null;
  isSymmetric: boolean;
  isTransitive: boolean;
  allowCycles: boolean;
  cardinality: Cardinality;
  generic: boolean;
}

export interface ConceptEndpoint {
  id: string;
  slug: string;
  name: string;
  status: EntityStatus;
}

export interface RelationSummary {
  id: string;
  versionId: string;
  versionNum: number;
  status: EntityStatus;
  source: ConceptEndpoint;
  target: ConceptEndpoint;
  type: { code: string; label: string };
}

export interface RelationDetail extends RelationSummary {
  createdAt: string;
  createdBy: { id: string; username: string };
  sources: SourceRef[];
  versionCount: number;
}

/** Una arista vista desde uno de sus extremos, para el articulo de un concepto. */
export interface AdjacentRelation {
  relationId: string;
  /** "outgoing" si el concepto consultado es el origen. */
  direction: "outgoing" | "incoming";
  type: { code: string; label: string; inverseLabel: string | null };
  /** El concepto del otro extremo. */
  other: ConceptEndpoint;
  status: EntityStatus;
}

/**
 * Resuelve el codigo de un tipo de relacion en un dominio. Acepta los genericos
 * del motor (domain_id NULL) y los propios del dominio, igual que el trigger
 * check_relation_domain.
 */
export async function findRelationTypeByCode(
  db: Kysely<Database>,
  domainId: string,
  code: string,
): Promise<RelationTypeRef | undefined> {
  const row = await db
    .selectFrom("relation_type as rt")
    .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id")
    .select([
      "rt.id as id",
      "rt.code as code",
      "rt.label as label",
      "inv.code as inverseCode",
      "rt.is_symmetric as isSymmetric",
      "rt.is_transitive as isTransitive",
      "rt.allow_cycles as allowCycles",
      "rt.cardinality as cardinality",
      "rt.domain_id as domainId",
    ])
    .where("rt.code", "=", code)
    .where((eb) =>
      eb.or([eb("rt.domain_id", "is", null), eb("rt.domain_id", "=", domainId)]),
    )
    // Si un dominio redefine un codigo generico, gana el del dominio.
    .orderBy("rt.domain_id", "asc")
    .executeTakeFirst();

  if (row === undefined) return undefined;
  const { domainId: owner, ...rest } = row;
  return { ...rest, generic: owner === null };
}

/** Metadatos de un tipo de relacion por id, para las reglas que miran su politica. */
export async function getRelationTypeById(
  db: Kysely<Database>,
  id: string,
): Promise<RelationTypeRef | undefined> {
  const row = await db
    .selectFrom("relation_type as rt")
    .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id")
    .select([
      "rt.id as id",
      "rt.code as code",
      "rt.label as label",
      "inv.code as inverseCode",
      "rt.is_symmetric as isSymmetric",
      "rt.is_transitive as isTransitive",
      "rt.allow_cycles as allowCycles",
      "rt.cardinality as cardinality",
      "rt.domain_id as domainId",
    ])
    .where("rt.id", "=", id)
    .executeTakeFirst();

  if (row === undefined) return undefined;
  const { domainId: owner, ...rest } = row;
  return { ...rest, generic: owner === null };
}

export async function listRelationTypes(
  db: Kysely<Database>,
  domainId: string,
): Promise<RelationTypeRef[]> {
  const rows = await db
    .selectFrom("relation_type as rt")
    .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id")
    .select([
      "rt.id as id",
      "rt.code as code",
      "rt.label as label",
      "inv.code as inverseCode",
      "rt.is_symmetric as isSymmetric",
      "rt.is_transitive as isTransitive",
      "rt.allow_cycles as allowCycles",
      "rt.cardinality as cardinality",
      "rt.domain_id as domainId",
    ])
    .where((eb) =>
      eb.or([eb("rt.domain_id", "is", null), eb("rt.domain_id", "=", domainId)]),
    )
    .orderBy("rt.code", "asc")
    .execute();

  return rows.map(({ domainId: owner, ...rest }) => ({
    ...rest,
    generic: owner === null,
  }));
}

export interface CurrentRelationVersion {
  relationId: string;
  domainId: string;
  versionId: string;
  versionNum: number;
  sourceConceptId: string;
  targetConceptId: string;
  relationTypeId: string;
  status: EntityStatus;
}

/** Version vigente de una relacion segun su head. */
export async function getCurrentRelationVersion(
  db: Kysely<Database>,
  relationId: string,
): Promise<CurrentRelationVersion | undefined> {
  return db
    .selectFrom("relation as r")
    .innerJoin("relation_head as h", "h.relation_id", "r.id")
    .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .select([
      "r.id as relationId",
      "sc.domain_id as domainId",
      "rv.id as versionId",
      "rv.version_num as versionNum",
      "rv.source_concept_id as sourceConceptId",
      "rv.target_concept_id as targetConceptId",
      "rv.relation_type_id as relationTypeId",
      "rv.status as status",
    ])
    .where("r.id", "=", relationId)
    .executeTakeFirst();
}

/**
 * Busca la relacion publicada que forma un trio concreto. Es como se identifica
 * una relacion en lenguaje humano, ya que no tiene slug: "quic requires udp".
 */
export async function findPublishedRelationByTriple(
  db: Kysely<Database>,
  domainId: string,
  sourceSlug: string,
  typeCode: string,
  targetSlug: string,
): Promise<{ id: string } | undefined> {
  return db
    .selectFrom("relation as r")
    .innerJoin("relation_head as h", "h.relation_id", "r.id")
    .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
    .select("r.id as id")
    .where("sc.domain_id", "=", domainId)
    .where("sc.slug", "=", sourceSlug)
    .where("tc.slug", "=", targetSlug)
    .where("rt.code", "=", typeCode)
    .executeTakeFirst();
}

const RELATION_COLUMNS = [
  "r.id as id",
  "rv.id as versionId",
  "rv.version_num as versionNum",
  "rv.status as status",
  "sc.id as sourceId",
  "sc.slug as sourceSlug",
  "scv.name as sourceName",
  "scv.status as sourceStatus",
  "tc.id as targetId",
  "tc.slug as targetSlug",
  "tcv.name as targetName",
  "tcv.status as targetStatus",
  "rt.code as typeCode",
  "rt.label as typeLabel",
] as const;

interface RelationRow {
  id: string;
  versionId: string;
  versionNum: number;
  status: EntityStatus;
  sourceId: string;
  sourceSlug: string;
  sourceName: string;
  sourceStatus: EntityStatus;
  targetId: string;
  targetSlug: string;
  targetName: string;
  targetStatus: EntityStatus;
  typeCode: string;
  typeLabel: string;
}

function toRelationSummary(row: RelationRow): RelationSummary {
  return {
    id: row.id,
    versionId: row.versionId,
    versionNum: row.versionNum,
    status: row.status,
    source: {
      id: row.sourceId,
      slug: row.sourceSlug,
      name: row.sourceName,
      status: row.sourceStatus,
    },
    target: {
      id: row.targetId,
      slug: row.targetSlug,
      name: row.targetName,
      status: row.targetStatus,
    },
    type: { code: row.typeCode, label: row.typeLabel },
  };
}

/** Consulta base de relaciones vigentes de un dominio, con sus dos extremos resueltos. */
function relationsOfDomain(db: Kysely<Database>, domainId: string) {
  return db
    .selectFrom("relation as r")
    .innerJoin("relation_head as h", "h.relation_id", "r.id")
    .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .innerJoin("concept_head as sch", "sch.concept_id", "sc.id")
    .innerJoin("concept_version as scv", "scv.id", "sch.current_version_id")
    .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
    .innerJoin("concept_head as tch", "tch.concept_id", "tc.id")
    .innerJoin("concept_version as tcv", "tcv.id", "tch.current_version_id")
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
    .where("sc.domain_id", "=", domainId);
}

export interface ListRelationsOptions {
  /** Codigo del tipo de relacion. */
  type?: string;
  /** Slug de un concepto: devuelve las aristas donde participa, en cualquier direccion. */
  concept?: string;
  status?: EntityStatus;
  limit: number;
  offset: number;
}

export async function listRelations(
  db: Kysely<Database>,
  domainId: string,
  options: ListRelationsOptions,
): Promise<{ total: number; items: RelationSummary[] }> {
  const base = relationsOfDomain(db, domainId)
    .$if(options.status !== undefined, (qb) => qb.where("rv.status", "=", options.status!))
    .$if(options.type !== undefined, (qb) => qb.where("rt.code", "=", options.type!))
    .$if(options.concept !== undefined, (qb) =>
      qb.where((eb) =>
        eb.or([eb("sc.slug", "=", options.concept!), eb("tc.slug", "=", options.concept!)]),
      ),
    );

  const { total } = await base
    .select((eb) => eb.fn.countAll<number>().as("total"))
    .executeTakeFirstOrThrow();

  const items = await base
    .select(RELATION_COLUMNS)
    .orderBy("rt.code", "asc")
    .orderBy("scv.name", "asc")
    .orderBy("tcv.name", "asc")
    .limit(options.limit)
    .offset(options.offset)
    .execute();

  return { total: Number(total), items: items.map(toRelationSummary) };
}

export async function getRelationDetail(
  db: Kysely<Database>,
  domainId: string,
  relationId: string,
): Promise<RelationDetail> {
  const row = await relationsOfDomain(db, domainId)
    .innerJoin("app_user as u", "u.id", "rv.created_by")
    .select([...RELATION_COLUMNS, "rv.created_at as createdAt", "u.id as authorId", "u.username as authorUsername"])
    .where("r.id", "=", relationId)
    .executeTakeFirst();

  if (row === undefined) {
    throw new NotFoundError(`No existe la relacion ${relationId} en este dominio.`);
  }

  const [sources, counted] = await Promise.all([
    getSourcesForRelationVersion(db, row.versionId),
    db
      .selectFrom("relation_version")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .where("relation_id", "=", relationId)
      .executeTakeFirstOrThrow(),
  ]);

  return {
    ...toRelationSummary(row),
    createdAt: new Date(row.createdAt as unknown as string).toISOString(),
    createdBy: { id: row.authorId, username: row.authorUsername },
    sources,
    versionCount: Number(counted.total),
  };
}

export async function getSourcesForRelationVersion(
  db: Kysely<Database>,
  relationVersionId: string,
): Promise<SourceRef[]> {
  return db
    .selectFrom("evidence as e")
    .innerJoin("source as s", "s.id", "e.source_id")
    .select([
      "s.id as id",
      "s.title as title",
      "s.url as url",
      "s.citation as citation",
      "s.source_type as sourceType",
      "e.note as note",
    ])
    .where("e.relation_version_id", "=", relationVersionId)
    .orderBy("s.title", "asc")
    .execute();
}

export interface RelationVersionHistoryEntry {
  versionId: string;
  versionNum: number;
  status: EntityStatus;
  type: { code: string; label: string };
  source: { slug: string };
  target: { slug: string };
  createdAt: string;
  createdBy: { id: string; username: string };
  isCurrent: boolean;
}

export async function listRelationVersions(
  db: Kysely<Database>,
  relationId: string,
): Promise<RelationVersionHistoryEntry[]> {
  const rows = await db
    .selectFrom("relation_version as rv")
    .innerJoin("app_user as u", "u.id", "rv.created_by")
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
    .leftJoin("relation_head as h", "h.current_version_id", "rv.id")
    .select([
      "rv.id as versionId",
      "rv.version_num as versionNum",
      "rv.status as status",
      "rv.created_at as createdAt",
      "rt.code as typeCode",
      "rt.label as typeLabel",
      "sc.slug as sourceSlug",
      "tc.slug as targetSlug",
      "u.id as authorId",
      "u.username as authorUsername",
      "h.relation_id as headRelationId",
    ])
    .where("rv.relation_id", "=", relationId)
    .orderBy("rv.version_num", "desc")
    .execute();

  if (rows.length === 0) {
    throw new NotFoundError(`No existe la relacion ${relationId}.`);
  }

  return rows.map((row) => ({
    versionId: row.versionId,
    versionNum: row.versionNum,
    status: row.status,
    type: { code: row.typeCode, label: row.typeLabel },
    source: { slug: row.sourceSlug },
    target: { slug: row.targetSlug },
    createdAt: new Date(row.createdAt as unknown as string).toISOString(),
    createdBy: { id: row.authorId, username: row.authorUsername },
    isCurrent: row.headRelationId !== null,
  }));
}

/**
 * Aristas publicadas en las que participa un concepto, en ambas direcciones.
 * Es lo que necesita la vista articulo para mostrar "requiere / es requerido por".
 */
export async function getAdjacentRelations(
  db: Kysely<Database>,
  conceptId: string,
): Promise<AdjacentRelation[]> {
  const rows = await db
    .selectFrom("relation as r")
    .innerJoin("relation_head as h", "h.relation_id", "r.id")
    .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
    .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
    .innerJoin("concept_head as sch", "sch.concept_id", "sc.id")
    .innerJoin("concept_version as scv", "scv.id", "sch.current_version_id")
    .innerJoin("concept_head as tch", "tch.concept_id", "tc.id")
    .innerJoin("concept_version as tcv", "tcv.id", "tch.current_version_id")
    .select([
      "r.id as relationId",
      "rv.status as status",
      "rt.code as typeCode",
      "rt.label as typeLabel",
      "inv.label as inverseLabel",
      "rv.source_concept_id as sourceConceptId",
      "sc.id as sourceId",
      "sc.slug as sourceSlug",
      "scv.name as sourceName",
      "scv.status as sourceStatus",
      "tc.id as targetId",
      "tc.slug as targetSlug",
      "tcv.name as targetName",
      "tcv.status as targetStatus",
    ])
    .where("rv.status", "=", "published")
    .where((eb) =>
      eb.or([
        eb("rv.source_concept_id", "=", conceptId),
        eb("rv.target_concept_id", "=", conceptId),
      ]),
    )
    .orderBy("rt.code", "asc")
    .execute();

  return rows.map((row) => {
    const outgoing = row.sourceConceptId === conceptId;
    return {
      relationId: row.relationId,
      direction: outgoing ? ("outgoing" as const) : ("incoming" as const),
      type: {
        code: row.typeCode,
        label: row.typeLabel,
        inverseLabel: row.inverseLabel,
      },
      other: outgoing
        ? {
            id: row.targetId,
            slug: row.targetSlug,
            name: row.targetName,
            status: row.targetStatus,
          }
        : {
            id: row.sourceId,
            slug: row.sourceSlug,
            name: row.sourceName,
            status: row.sourceStatus,
          },
      status: row.status,
    };
  });
}

export interface GraphNode {
  id: string;
  slug: string;
  name: string;
  kind: string | null;
  status: EntityStatus;
  /** Numero de aristas publicadas incidentes, util para dimensionar el nodo. */
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  label: string;
}

/**
 * El grafo publicado del dominio en una sola respuesta: nodos y aristas.
 * Es la forma que consume la vista mapa, para no hacer N peticiones.
 */
export async function getDomainGraph(
  db: Kysely<Database>,
  domainId: string,
): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  const [conceptRows, edgeRows] = await Promise.all([
    db
      .selectFrom("concept as c")
      .innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
      .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
      .select([
        "c.id as id",
        "c.slug as slug",
        "cv.name as name",
        "cv.status as status",
        "ck.code as kind",
      ])
      .where("c.domain_id", "=", domainId)
      .orderBy("cv.name", "asc")
      .execute(),
    relationsOfDomain(db, domainId)
      .where("rv.status", "=", "published")
      .select([
        "r.id as id",
        "sc.slug as source",
        "tc.slug as target",
        "rt.code as type",
        "rt.label as label",
      ])
      .execute(),
  ]);

  const degree = new Map<string, number>();
  for (const edge of edgeRows) {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  }

  return {
    nodes: conceptRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      kind: row.kind,
      status: row.status,
      degree: degree.get(row.slug) ?? 0,
    })),
    edges: edgeRows,
  };
}

/**
 * Aristas publicadas de un tipo, como lista de adyacencia.
 *
 * La deteccion de ciclos NO la usa: `relation_no_illegal_cycle` resuelve la
 * alcanzabilidad con un CTE recursivo, que no se trae el subgrafo entero a
 * memoria y ademas devuelve el camino concreto que se le ensena al revisor.
 * Esto queda para quien necesite recorrer el subgrafo en cliente.
 */
export async function publishedAdjacency(
  db: Kysely<Database>,
  domainId: string,
  relationTypeId: string,
): Promise<Map<string, string[]>> {
  const rows = await db
    .selectFrom("relation_head as h")
    .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
    .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
    .select(["rv.source_concept_id as source", "rv.target_concept_id as target"])
    .where("rv.status", "=", "published")
    .where("rv.relation_type_id", "=", relationTypeId)
    .where("sc.domain_id", "=", domainId)
    .execute();

  const adjacency = new Map<string, string[]>();
  for (const row of rows) {
    const outgoing = adjacency.get(row.source) ?? [];
    outgoing.push(row.target);
    adjacency.set(row.source, outgoing);
  }
  return adjacency;
}
