/**
 * Carga y cachea el grafo publicado en memoria.
 *
 * **Es el unico fichero de graph/ que habla con Postgres.** Todo lo demas recibe
 * el snapshot ya construido, lo que hace que los algoritmos se puedan probar sin
 * base de datos y que un analisis transitivo no pueda degenerar en N+1: se paga
 * una carga y se recorre en memoria.
 *
 * ## Por que cabe en memoria
 *
 * El grafo publicado son conceptos, aristas y usos en rutas: hoy 195 nodos y 209
 * aristas, del orden de 100 kB de objetos. Betweenness sobre eso (Brandes, V*E)
 * son 40.000 operaciones, milisegundos. No hace falta ni cola ni cache externa, y
 * meterlas seria infraestructura para un problema que no existe.
 *
 * Cuando deje de caber —decenas de miles de conceptos— lo que hay que cambiar
 * esta acotado a este fichero y a `metrics.ts`: cargar por componente conexa o
 * materializar la centralidad en una tabla que se recalcule al cerrar un merge.
 * La forma del snapshot no cambiaria.
 *
 * ## La revision, y por que no es un TTL
 *
 * Un TTL sirve resultados viejos durante su ventana y recalcula cuando nadie ha
 * cambiado nada: falla en los dos sentidos. La revision es una huella del estado:
 *
 *   - `max(graph_event.event_seq)`, que avanza en CADA merge y es densa por
 *     construccion (ver engine/graphEvent.ts). Cubre conceptos y relaciones.
 *   - la ultima version de ruta y cuantas hay, porque una ruta se puede editar
 *     hoy sin pasar por el log de eventos (`PUT /routes/:id/blocks`).
 *
 * Cuesta una consulta barata por peticion y garantiza que un cambio se vea en la
 * siguiente. Es el mismo trato que hace `*_head`: la verdad esta en la base, esto
 * solo evita releerla entera.
 */
import { sql, type Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { SupportedLocale } from "../translation/locale.js";
import { LABEL_TRANSLATION_STATUSES, READABLE_TRANSLATION_STATUSES } from "../translation/status.js";
import type {
  GraphSnapshot,
  SnapshotConcept,
  SnapshotEdge,
  SnapshotRelationType,
  SnapshotUsage,
} from "./types.js";

interface RevisionRow {
  events: number;
  pathVersions: number;
  pathTouched: string | null;
  types: number;
}

/**
 * Huella del estado publicado. Cuatro agregados sobre tablas pequenas, una sola
 * ida a la base.
 */
async function readRevision(db: Kysely<Database>, locale: SupportedLocale): Promise<string> {
  const row = await sql<RevisionRow>`
    SELECT
      (SELECT coalesce(max(event_seq), 0) FROM graph_event)                    AS "events",
      (SELECT count(*) FROM learning_path_version)                            AS "pathVersions",
      (SELECT max(created_at)::text FROM learning_path_version)               AS "pathTouched",
      (SELECT count(*) FROM relation_type)                                    AS "types"
  `.execute(db);

  const value = row.rows[0];
  return [
    locale,
    value?.events ?? 0,
    value?.pathVersions ?? 0,
    value?.pathTouched ?? "",
    value?.types ?? 0,
  ].join("|");
}

/**
 * Un snapshot por idioma, y solo el ultimo de cada uno.
 *
 * Se cachea por idioma porque los nombres viajan traducidos y el analisis los
 * devuelve para pintar; el grafo en si es identico. Dos entradas es todo lo que
 * hay que guardar mientras los idiomas soportados sean dos: una cache con
 * politica de expulsion aqui seria maquinaria para un mapa de dos elementos.
 */
const cache = new Map<SupportedLocale, GraphSnapshot>();

/** Vacia la cache. Para los tests, que cambian el grafo entre casos. */
export function resetSnapshotCache(): void {
  cache.clear();
}

export async function loadGraphSnapshot(
  db: Kysely<Database>,
  locale: SupportedLocale = "es",
): Promise<GraphSnapshot> {
  const revision = await readRevision(db, locale);
  const cached = cache.get(locale);
  if (cached !== undefined && cached.revision === revision) return cached;

  const snapshot = await buildSnapshot(db, locale, revision);
  cache.set(locale, snapshot);
  return snapshot;
}

async function buildSnapshot(
  db: Kysely<Database>,
  locale: SupportedLocale,
  revision: string,
): Promise<GraphSnapshot> {
  // Cuatro consultas en paralelo, ninguna dependiente de otra. Es todo el grafo:
  // no hay una quinta por concepto ni por ruta.
  const [conceptRows, edgeRows, typeRows, usageRows] = await Promise.all([
    db
      .selectFrom("concept as c")
      .innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
      .innerJoin("knowledge_space as ks", "ks.id", "c.knowledge_space_id")
      .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
      .select([
        "c.id as id",
        "c.slug as slug",
        "cv.id as versionId",
        "cv.name as name",
        "cv.status as status",
        "ck.code as kindCode",
        "ck.label as kindLabel",
        "ks.code as spaceCode",
        "ks.name as spaceName",
      ])
      .execute(),
    db
      .selectFrom("relation as r")
      .innerJoin("relation_head as h", "h.relation_id", "r.id")
      .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
      .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
      .select([
        "r.id as id",
        "rv.source_concept_id as sourceId",
        "rv.target_concept_id as targetId",
        "rt.code as typeCode",
      ])
      .where("rv.status", "=", "published")
      .execute(),
    db
      .selectFrom("relation_type as rt")
      .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id")
      .select([
        "rt.code as code",
        "rt.label as label",
        "inv.code as inverseCode",
        "rt.is_symmetric as isSymmetric",
        "rt.semantic_group as group",
        "rt.semantic_direction as direction",
        "rt.traversal_weight as weight",
        "rt.in_dependencies as inDependencies",
        "rt.in_learning as inLearning",
        "rt.in_similarity as inSimilarity",
        "rt.display_priority as displayPriority",
      ])
      .execute(),
    db
      .selectFrom("learning_path_block_concept as lpbc")
      .innerJoin("learning_path_block as lpb", "lpb.id", "lpbc.learning_path_block_id")
      .innerJoin("learning_path_version as lpv", "lpv.id", "lpb.path_version_id")
      .innerJoin("learning_path_head as lph", (join) =>
        join
          .onRef("lph.path_id", "=", "lpv.path_id")
          .onRef("lph.current_version_id", "=", "lpv.id"),
      )
      .innerJoin("learning_path as lp", "lp.id", "lpv.path_id")
      .innerJoin("domain as d", "d.id", "lp.domain_id")
      .innerJoin("knowledge_space as ks", "ks.id", "d.knowledge_space_id")
      .select([
        "lpbc.concept_id as conceptId",
        "lpbc.role as role",
        "lpbc.required as required",
        "d.code as domainCode",
        "d.name as domainName",
        "ks.code as spaceCode",
        "ks.name as spaceName",
        "lp.id as routeId",
        "lp.slug as routeSlug",
        "lpv.id as pathVersionId",
        "lpv.title as routeTitle",
        "lpv.status as routeStatus",
        "lpb.id as blockId",
        "lpb.position as blockPosition",
        "lpb.title as blockTitle",
      ])
      .execute(),
  ]);

  // Los nombres traducidos se piden en bloque, no uno por concepto. En es no se
  // piden en absoluto: el original ya esta en la fila.
  const [conceptNames, routeTitles, blockTitles] =
    locale === "es"
      ? [new Map<string, string>(), new Map<string, string>(), new Map<string, string>()]
      : await loadTranslations(db, locale, conceptRows, usageRows);

  const concepts: SnapshotConcept[] = conceptRows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: conceptNames.get(row.versionId) ?? row.name,
    kind:
      row.kindCode !== null && row.kindLabel !== null
        ? { code: row.kindCode, label: row.kindLabel }
        : null,
    status: row.status,
    knowledgeSpace: { code: row.spaceCode, name: row.spaceName },
  }));

  const conceptById = new Map(concepts.map((concept) => [concept.id, concept]));
  const conceptBySlug = new Map(concepts.map((concept) => [concept.slug, concept]));

  const outgoing = new Map<string, SnapshotEdge[]>();
  const incoming = new Map<string, SnapshotEdge[]>();
  const edges: SnapshotEdge[] = [];
  for (const row of edgeRows) {
    // Una arista cuyos extremos no estan en el snapshot no se recorre: seria un
    // salto a un nodo que no existe. No deberia pasar (las FK lo impiden), pero
    // dejar el indice consistente es mas barato que descubrirlo en un recorrido.
    if (!conceptById.has(row.sourceId) || !conceptById.has(row.targetId)) continue;
    const edge: SnapshotEdge = {
      id: row.id,
      sourceId: row.sourceId,
      targetId: row.targetId,
      typeCode: row.typeCode,
    };
    edges.push(edge);
    push(outgoing, edge.sourceId, edge);
    push(incoming, edge.targetId, edge);
  }

  const types = new Map<string, SnapshotRelationType>(
    typeRows.map((row) => [
      row.code,
      {
        code: row.code,
        label: row.label,
        inverseCode: row.inverseCode,
        isSymmetric: row.isSymmetric,
        group: row.group,
        direction: row.direction,
        weight: Number(row.weight),
        inDependencies: row.inDependencies,
        inLearning: row.inLearning,
        inSimilarity: row.inSimilarity,
        displayPriority: row.displayPriority,
      },
    ]),
  );

  const usage: SnapshotUsage[] = usageRows.map((row) => ({
    conceptId: row.conceptId,
    space: { code: row.spaceCode, name: row.spaceName },
    domain: { code: row.domainCode, name: row.domainName },
    route: {
      id: row.routeId,
      slug: row.routeSlug,
      title: routeTitles.get(row.pathVersionId) ?? row.routeTitle,
      status: row.routeStatus as SnapshotUsage["route"]["status"],
    },
    block: {
      id: row.blockId,
      position: row.blockPosition,
      title: blockTitles.get(row.blockId) ?? row.blockTitle,
    },
    role: row.role,
    required: row.required,
  }));

  const usageByConcept = new Map<string, SnapshotUsage[]>();
  const usageByRoute = new Map<string, SnapshotUsage[]>();
  for (const use of usage) {
    push(usageByConcept, use.conceptId, use);
    push(usageByRoute, use.route.id, use);
  }

  return {
    revision,
    builtAt: new Date(),
    concepts,
    conceptById,
    conceptBySlug,
    edges,
    outgoing,
    incoming,
    types,
    usage,
    usageByConcept,
    usageByRoute,
    memo: { oriented: new Map() },
  };
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const existing = map.get(key);
  if (existing === undefined) map.set(key, [value]);
  else existing.push(value);
}

async function loadTranslations(
  db: Kysely<Database>,
  locale: SupportedLocale,
  conceptRows: readonly { versionId: string }[],
  usageRows: readonly { pathVersionId: string; blockId: string }[],
): Promise<[Map<string, string>, Map<string, string>, Map<string, string>]> {
  const versionIds = conceptRows.map((row) => row.versionId);
  const pathVersionIds = [...new Set(usageRows.map((row) => row.pathVersionId))];
  const blockIds = [...new Set(usageRows.map((row) => row.blockId))];

  const [conceptRowsTranslated, routeRowsTranslated, blockRowsTranslated] = await Promise.all([
    versionIds.length === 0
      ? []
      : db
          .selectFrom("concept_version_translation")
          .select(["concept_version_id as id", "name"])
          .where("concept_version_id", "in", versionIds)
          .where("locale", "=", locale)
          .where("status", "in", LABEL_TRANSLATION_STATUSES)
          .execute(),
    pathVersionIds.length === 0
      ? []
      : db
          .selectFrom("learning_path_version_translation")
          .select(["path_version_id as id", "title"])
          .where("path_version_id", "in", pathVersionIds)
          .where("locale", "=", locale)
          .where("status", "in", READABLE_TRANSLATION_STATUSES)
          .execute(),
    blockIds.length === 0
      ? []
      : db
          .selectFrom("learning_path_block_translation")
          .select(["block_id as id", "title"])
          .where("block_id", "in", blockIds)
          .where("locale", "=", locale)
          .execute(),
  ]);

  return [
    new Map(conceptRowsTranslated.map((row) => [row.id, row.name])),
    new Map(routeRowsTranslated.map((row) => [row.id, row.title])),
    new Map(blockRowsTranslated.map((row) => [row.id, row.title])),
  ];
}
