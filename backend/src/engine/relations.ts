/**
 * Lectura del grafo de relaciones.
 *
 * Igual que con los conceptos: el estado vigente se lee siempre por
 * relation_head -> relation_version, nunca por proposal.payload.
 *
 * `relation` nunca tuvo domain_id porque el dominio se derivaba de sus extremos.
 * Desde la 0014 tampoco lo tienen los extremos: una arista une dos conceptos
 * globales y punto. Con ello desaparecen las tres cosas que la 0012 habia
 * montado para gestionar el cruce — el filtro por dominio de los listados, los
 * nodos frontera del mapa y la distincion entre tipos genericos y propios — que
 * no se relajan, se quedan sin objeto.
 */
import type { Kysely } from "kysely";
import { ConflictError, NotFoundError } from "../lib/errors.js";
import type {
  Cardinality,
  Database,
  EntityStatus,
  RelationSemanticDirection,
  RelationSemanticGroup,
} from "../db/schema.js";
import { LABEL_TRANSLATION_STATUSES } from "../translation/status.js";
import type { SourceRef } from "./concepts.js";

export interface RelationTypeRef {
  id: string;
  code: string;
  label: string;
  knowledgeSpace: string;
  description: string;
  active: boolean;
  inverseCode: string | null;
  isSymmetric: boolean;
  isTransitive: boolean;
  allowCycles: boolean;
  cardinality: Cardinality;
  /**
   * Semantica del tipo (0028). Viaja al cliente porque es lo que le permite
   * AGRUPAR las conexiones de una ficha y ofrecer perspectivas del mapa sin
   * conocer el vocabulario: la interfaz pregunta "de que grupo es este tipo", no
   * "es este tipo requires".
   *
   * Sin esto, cada componente tendria su propia tabla de codigos y la primera
   * discrepancia entre dos de ellas seria invisible.
   */
  group: RelationSemanticGroup;
  direction: RelationSemanticDirection;
  weight: number;
  inDependencies: boolean;
  inLearning: boolean;
  inSimilarity: boolean;
  displayPriority: number;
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

const TYPE_COLUMNS = [
  "rt.id as id",
  "rt.code as code",
  "rt.label as label",
  "ks.code as knowledgeSpace",
  "rt.description as description",
  "rt.active as active",
  "inv.code as inverseCode",
  "rt.is_symmetric as isSymmetric",
  "rt.is_transitive as isTransitive",
  "rt.allow_cycles as allowCycles",
  "rt.cardinality as cardinality",
  "rt.semantic_group as group",
  "rt.semantic_direction as direction",
  "rt.traversal_weight as weight",
  "rt.in_dependencies as inDependencies",
  "rt.in_learning as inLearning",
  "rt.in_similarity as inSimilarity",
  "rt.display_priority as displayPriority",
] as const;

function relationTypes(db: Kysely<Database>) {
  return db
    .selectFrom("relation_type as rt")
    .innerJoin("knowledge_space as ks", "ks.id", "rt.knowledge_space_id")
    .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id");
}

/** Resuelve el codigo de un tipo de relacion. Unico en todo el catalogo. */
export async function findRelationTypeByCode(
  db: Kysely<Database>,
  code: string,
  knowledgeSpace?: string,
): Promise<RelationTypeRef | undefined> {
  return relationTypes(db).select(TYPE_COLUMNS).where("rt.code", "=", code)
    .$if(knowledgeSpace !== undefined, (qb) => qb.where("ks.code", "=", knowledgeSpace!)).executeTakeFirst();
}

/** Metadatos de un tipo por id, para las reglas que miran su politica. */
export async function getRelationTypeById(
  db: Kysely<Database>,
  id: string,
): Promise<RelationTypeRef | undefined> {
  return relationTypes(db).select(TYPE_COLUMNS).where("rt.id", "=", id).executeTakeFirst();
}

export async function listRelationTypes(
  db: Kysely<Database>,
  knowledgeSpace?: string,
  includeInactive = false,
): Promise<RelationTypeRef[]> {
  return relationTypes(db).select(TYPE_COLUMNS)
    .$if(knowledgeSpace !== undefined, (qb) => qb.where("ks.code", "=", knowledgeSpace!))
    .$if(!includeInactive, (qb) => qb.where("rt.active", "=", true))
    .orderBy("rt.display_priority", "asc").orderBy("rt.code", "asc").execute();
}

export interface RelationTypeInput {
  code: string;
  label: string;
  description: string;
  inverseCode: string | null;
  isSymmetric: boolean;
  isTransitive: boolean;
  allowCycles: boolean;
  cardinality: Cardinality;
  group: string;
  direction: RelationSemanticDirection;
  weight: number;
  inDependencies: boolean;
  inLearning: boolean;
  inSimilarity: boolean;
  displayPriority: number;
  active: boolean;
}

export async function createRelationType(
  db: Kysely<Database>, knowledgeSpace: string, input: RelationTypeInput,
): Promise<RelationTypeRef> {
  const space = await db.selectFrom("knowledge_space").select("id").where("code", "=", knowledgeSpace).executeTakeFirst();
  if (space === undefined) throw new NotFoundError(`No existe el espacio de conocimiento "${knowledgeSpace}".`);
  const existing = await findRelationTypeByCode(db, input.code, knowledgeSpace);
  if (existing !== undefined) throw new ConflictError(`Ya existe el tipo "${input.code}" en ${knowledgeSpace}.`);
  const inverse = input.inverseCode === null ? undefined : await findRelationTypeByCode(db, input.inverseCode, knowledgeSpace);
  if (input.inverseCode !== null && inverse === undefined) throw new NotFoundError(`No existe el tipo inverso "${input.inverseCode}" en ${knowledgeSpace}.`);
  const inserted = await db.insertInto("relation_type").values({
    knowledge_space_id: space.id, code: input.code, label: input.label, description: input.description,
    inverse_type_id: inverse?.id ?? null, is_symmetric: input.isSymmetric, is_transitive: input.isTransitive,
    allow_cycles: input.allowCycles, cardinality: input.cardinality, semantic_group: input.group,
    semantic_direction: input.direction, traversal_weight: input.weight, in_dependencies: input.inDependencies,
    in_learning: input.inLearning, in_similarity: input.inSimilarity, display_priority: input.displayPriority,
    active: input.active,
  }).returning("id").executeTakeFirstOrThrow();
  return (await getRelationTypeById(db, inserted.id))!;
}

export async function updateRelationType(
  db: Kysely<Database>, knowledgeSpace: string, code: string, input: Omit<RelationTypeInput, "code">,
): Promise<RelationTypeRef> {
  const current = await findRelationTypeByCode(db, code, knowledgeSpace);
  if (current === undefined) throw new NotFoundError(`No existe el tipo "${code}" en ${knowledgeSpace}.`);
  const inverse = input.inverseCode === null ? undefined : await findRelationTypeByCode(db, input.inverseCode, knowledgeSpace);
  if (input.inverseCode !== null && inverse === undefined) throw new NotFoundError(`No existe el tipo inverso "${input.inverseCode}" en ${knowledgeSpace}.`);
  await db.updateTable("relation_type").set({
    label: input.label, description: input.description, inverse_type_id: inverse?.id ?? null,
    is_symmetric: input.isSymmetric, is_transitive: input.isTransitive, allow_cycles: input.allowCycles,
    cardinality: input.cardinality, semantic_group: input.group, semantic_direction: input.direction,
    traversal_weight: input.weight, in_dependencies: input.inDependencies, in_learning: input.inLearning,
    in_similarity: input.inSimilarity, display_priority: input.displayPriority, active: input.active,
  }).where("id", "=", current.id).execute();
  return (await getRelationTypeById(db, current.id))!;
}

export interface CurrentRelationVersion {
  relationId: string;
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
    .select([
      "r.id as relationId",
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
 *
 * Ya no hace falta acotar por dominio para desambiguar: con slugs globales el
 * trio identifica una sola arista en todo el grafo.
 */
export async function findPublishedRelationByTriple(
  db: Kysely<Database>,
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

/** Relaciones vigentes con sus dos extremos resueltos. */
function publishedRelations(db: Kysely<Database>) {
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
    .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id");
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
  options: ListRelationsOptions,
): Promise<{ total: number; items: RelationSummary[] }> {
  const base = publishedRelations(db)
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
  relationId: string,
): Promise<RelationDetail> {
  const row = await publishedRelations(db)
    .innerJoin("app_user as u", "u.id", "rv.created_by")
    .select([
      ...RELATION_COLUMNS,
      "rv.created_at as createdAt",
      "u.id as authorId",
      "u.username as authorUsername",
    ])
    .where("r.id", "=", relationId)
    .executeTakeFirst();

  if (row === undefined) {
    throw new NotFoundError(`No existe la relacion ${relationId}.`);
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
  locale: "es" | "en" = "es",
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
      "scv.id as sourceVersionId",
      "scv.status as sourceStatus",
      "tc.id as targetId",
      "tc.slug as targetSlug",
      "tcv.name as targetName",
      "tcv.id as targetVersionId",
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

  const versionIds = [...new Set(rows.flatMap((row) => [row.sourceVersionId, row.targetVersionId]))];
  const translations = locale === "es" || versionIds.length === 0 ? [] : await db.selectFrom("concept_version_translation")
    .select(["concept_version_id", "name"]).where("concept_version_id", "in", versionIds).where("locale", "=", locale)
    .where("status", "in", LABEL_TRANSLATION_STATUSES).execute();
  const names = new Map(translations.map((item) => [item.concept_version_id, item.name]));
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
            name: names.get(row.targetVersionId) ?? row.targetName,
            status: row.targetStatus,
          }
        : {
            id: row.sourceId,
            slug: row.sourceSlug,
            name: names.get(row.sourceVersionId) ?? row.sourceName,
            status: row.sourceStatus,
          },
      status: row.status,
    };
  });
}

export interface GraphNode {
  id: string;
  /**
   * Identidad del nodo dentro del grafo. Vuelve a ser el slug a secas: la 0012
   * habia tenido que componer "dominio/slug" porque dos dominios podian tener
   * cada uno su "tcp" y Cytoscape habria fundido los dos nodos en uno. Con
   * unicidad global ese riesgo desaparece en origen.
   */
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
 * El grafo publicado completo en una sola respuesta: nodos y aristas. Es la
 * forma que consume la vista mapa, para no hacer N peticiones.
 *
 * Es uno solo porque el conocimiento es uno solo. Antes habia un grafo por
 * dominio y las aristas que salian arrastraban el concepto del otro extremo como
 * "nodo frontera", dibujado hueco para decir que no era de la casa. Sin dominios
 * no hay frontera que dibujar; si algun dia hace falta ver menos que todo, el
 * recorte natural es por ruta o por vecindad de un concepto, no por dominio.
 */
export async function getGraph(
  db: Kysely<Database>,
  locale: "es" | "en" = "es",
  knowledgeSpace?: string,
): Promise<{ nodes: GraphNode[]; edges: GraphEdge[] }> {
  const [conceptRows, edgeRows] = await Promise.all([
    db
      .selectFrom("concept as c")
      .innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
      .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
      .$if(knowledgeSpace !== undefined, (qb) => qb.innerJoin("knowledge_space as ks", "ks.id", "c.knowledge_space_id").where("ks.code", "=", knowledgeSpace!))
      .select([
        "c.id as id",
        "c.slug as slug",
        "cv.name as name",
        "cv.status as status",
        "ck.code as kind",
      ])
      .orderBy("cv.name", "asc")
      .execute(),
    publishedRelations(db)
      .$if(knowledgeSpace !== undefined, (qb) => qb.innerJoin("knowledge_space as ks", "ks.id", "sc.knowledge_space_id").where("ks.code", "=", knowledgeSpace!))
      .where("rv.status", "=", "published")
      .select([
        "r.id as id",
        "sc.slug as sourceSlug",
        "tc.slug as targetSlug",
        "rt.code as type",
        "rt.label as label",
      ])
      .execute(),
  ]);

  const translations = locale === "es" || conceptRows.length === 0 ? [] : await db
    .selectFrom("concept_version_translation as cvt")
    .innerJoin("concept_head as h", "h.current_version_id", "cvt.concept_version_id")
    .select(["h.concept_id as conceptId", "cvt.name"]).where("h.concept_id", "in", conceptRows.map((row) => row.id))
    .where("cvt.locale", "=", locale).where("cvt.status", "in", LABEL_TRANSLATION_STATUSES).execute();
  const names = new Map(translations.map((item) => [item.conceptId, item.name]));
  const nodes = new Map<string, GraphNode>(
    conceptRows.map((row) => [
      row.slug,
      {
        id: row.id,
        slug: row.slug,
        name: names.get(row.id) ?? row.name,
        kind: row.kind,
        status: row.status,
        degree: 0,
      },
    ]),
  );

  const edges: GraphEdge[] = edgeRows.map((row) => {
    for (const slug of [row.sourceSlug, row.targetSlug]) {
      const node = nodes.get(slug);
      if (node !== undefined) node.degree += 1;
    }
    return {
      id: row.id,
      source: row.sourceSlug,
      target: row.targetSlug,
      type: row.type,
      label: row.label,
    };
  });

  return { nodes: [...nodes.values()], edges };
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
  relationTypeId: string,
): Promise<Map<string, string[]>> {
  const rows = await db
    .selectFrom("relation_head as h")
    .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
    .select(["rv.source_concept_id as source", "rv.target_concept_id as target"])
    .where("rv.status", "=", "published")
    .where("rv.relation_type_id", "=", relationTypeId)
    .execute();

  const adjacency = new Map<string, string[]>();
  for (const row of rows) {
    const outgoing = adjacency.get(row.source) ?? [];
    outgoing.push(row.target);
    adjacency.set(row.source, outgoing);
  }
  return adjacency;
}
