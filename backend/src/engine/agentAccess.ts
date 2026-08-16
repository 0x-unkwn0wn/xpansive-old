import { sql, type Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { SupportedLocale } from "../translation/locale.js";
import { BadRequestError, NotFoundError } from "../lib/errors.js";
import { getConceptDetail } from "./concepts.js";
import { getKnowledgeSpaceByCode, listKnowledgeSpaces } from "./knowledgeSpaces.js";
import { getLearningPathBySlug, listPublishedLearningPaths } from "./learningPaths.js";
import { loadGraphSnapshot } from "../graph/snapshot.js";
import { listRelationTypes } from "./relations.js";

export const AGENT_GRAPH_MAX_DEPTH = 4;
export const AGENT_GRAPH_MAX_NODES = 250;
export const AGENT_GRAPH_MAX_EDGES = 500;

export async function getAgentSpace(db: Kysely<Database>, code: string) {
  const space = await getKnowledgeSpaceByCode(db, code);
  const [areas, relationTypes] = await Promise.all([
    db.selectFrom("domain").select(["id", "code", "name", "description"])
      .where("knowledge_space_id", "=", space.id).orderBy("name").execute(),
    listRelationTypes(db, code),
  ]);
  return { ...space, areas, relationTypes };
}

export async function listAgentSpaces(db: Kysely<Database>) { return { items: await listKnowledgeSpaces(db) }; }

export async function listAgentAreas(db: Kysely<Database>, space?: string) {
  const items = await db.selectFrom("domain as d").innerJoin("knowledge_space as ks", "ks.id", "d.knowledge_space_id")
    .select(["d.id", "d.code", "d.name", "d.description", "ks.code as spaceCode", "ks.name as spaceName"])
    .$if(space !== undefined, (q) => q.where("ks.code", "=", space!)).orderBy("d.name").execute();
  return { items: items.map(({ spaceCode, spaceName, ...area }) => ({ ...area, space: { code: spaceCode, name: spaceName } })) };
}

export async function getAgentArea(db: Kysely<Database>, code: string, locale: SupportedLocale) {
  const area = await db.selectFrom("domain as d").innerJoin("knowledge_space as ks", "ks.id", "d.knowledge_space_id")
    .select(["d.id", "d.code", "d.name", "d.description", "ks.code as spaceCode", "ks.name as spaceName"])
    .where("d.code", "=", code).executeTakeFirst();
  if (!area) throw new NotFoundError(`No existe el area "${code}".`);
  const routes = await listPublishedLearningPaths(db, code, locale);
  const { spaceCode, spaceName, ...rest } = area;
  return { ...rest, space: { code: spaceCode, name: spaceName }, routes };
}

async function resolveConcept(db: Kysely<Database>, key: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key);
  const row = await db.selectFrom("concept").select(["id", "slug"])
    .where(uuid ? "id" : "slug", "=", key).executeTakeFirst();
  if (!row) throw new NotFoundError(`No existe el concepto "${key}".`);
  return row;
}

export async function getAgentConceptContext(db: Kysely<Database>, key: string, locale: SupportedLocale) {
  const ref = await resolveConcept(db, key);
  const [concept, snapshot] = await Promise.all([getConceptDetail(db, ref.slug, locale), loadGraphSnapshot(db, locale)]);
  const explicit = [...(snapshot.outgoing.get(ref.id) ?? []), ...(snapshot.incoming.get(ref.id) ?? [])].map((edge) => {
    const outgoing = edge.sourceId === ref.id;
    const other = snapshot.conceptById.get(outgoing ? edge.targetId : edge.sourceId)!;
    const type = snapshot.types.get(edge.typeCode)!;
    return { id: edge.id, direction: outgoing ? "outgoing" : "incoming", type: { code: type.code, label: type.label, semanticGroup: type.group, semanticDirection: type.direction, inDependencies: type.inDependencies, inLearning: type.inLearning, inSimilarity: type.inSimilarity }, concept: other };
  });
  const dependencies = explicit.filter((r) => r.type.inDependencies && ((r.direction === "outgoing" && r.type.semanticDirection === "forward") || (r.direction === "incoming" && r.type.semanticDirection === "backward"))).map((r) => r.concept);
  const dependents = explicit.filter((r) => r.type.inDependencies && ((r.direction === "incoming" && r.type.semanticDirection === "forward") || (r.direction === "outgoing" && r.type.semanticDirection === "backward"))).map((r) => r.concept);
  const prerequisites = explicit.filter((r) => r.type.inLearning && ((r.direction === "outgoing" && r.type.semanticDirection === "forward") || (r.direction === "incoming" && r.type.semanticDirection === "backward"))).map((r) => r.concept);
  const relatedConcepts = explicit.filter((r) => r.type.semanticGroup === "comparison" || r.type.inSimilarity).map((r) => r.concept);
  const alternatives = explicit.filter((r) => r.type.code.includes("alternative") || r.type.code.includes("alternative_to")).map((r) => r.concept);
  const usages = (snapshot.usageByConcept.get(ref.id) ?? []).filter((u) => u.route.status === "published");
  const routes = usages.map((use) => ({ ...use.route, area: use.domain, space: use.space, position: { block: use.block, role: use.role, required: use.required } }));
  const nextConcepts = usages.flatMap((use) => (snapshot.usageByRoute.get(use.route.id) ?? []).filter((candidate) => candidate.route.status === "published" && candidate.block.position === use.block.position + 1).map((candidate) => snapshot.conceptById.get(candidate.conceptId)!));
  return {
    contentLocale: locale, concept,
    space: snapshot.conceptById.get(ref.id)!.knowledgeSpace,
    areas: [...new Map(usages.map((u) => [u.domain.code, u.domain])).values()],
    relations: explicit, prerequisites: unique(prerequisites), dependencies: unique(dependencies), dependents: unique(dependents),
    relatedConcepts: unique(relatedConcepts), alternatives: unique(alternatives), nextConcepts: unique(nextConcepts), routes,
    graphPosition: { routeCount: routes.length, areaCount: new Set(usages.map((u) => u.domain.code)).size, incomingRelationCount: snapshot.incoming.get(ref.id)?.length ?? 0, outgoingRelationCount: snapshot.outgoing.get(ref.id)?.length ?? 0 },
    semantics: { relations: "explicit", prerequisites: "derived from explicit relations marked for learning and dependency analysis", dependencies: "derived from explicit relation semantics", dependents: "inverse dependency view", nextConcepts: "derived only from adjacent route blocks; not a technical relation" },
  };
}

function unique<T extends { id: string }>(items: T[]): T[] { return [...new Map(items.map((item) => [item.id, item])).values()]; }

export async function exploreAgentGraph(db: Kysely<Database>, input: { conceptIds: string[]; depth: number; relationTypes?: string[] }, locale: SupportedLocale) {
  const snapshot = await loadGraphSnapshot(db, locale);
  const allowed = input.relationTypes === undefined ? new Set(snapshot.types.keys()) : new Set(input.relationTypes);
  const invalid = [...allowed].filter((type) => !snapshot.types.has(type));
  if (invalid.length) throw new BadRequestError("Hay tipos de relacion desconocidos.", { relationTypes: invalid });
  const seeds = input.conceptIds.map((id) => snapshot.conceptById.get(id) ?? snapshot.conceptBySlug.get(id));
  if (seeds.some((c) => c === undefined)) throw new NotFoundError("Uno o mas conceptos no existen o no estan publicados.");
  const distance = new Map(seeds.map((c) => [c!.id, 0])); const queue = seeds.map((c) => c!.id); const edges = new Map<string, typeof snapshot.edges[number]>();
  while (queue.length) {
    const current = queue.shift()!; const depth = distance.get(current)!; if (depth >= input.depth) continue;
    for (const edge of [...(snapshot.outgoing.get(current) ?? []), ...(snapshot.incoming.get(current) ?? [])]) {
      if (!allowed.has(edge.typeCode)) continue;
      edges.set(edge.id, edge); if (edges.size > AGENT_GRAPH_MAX_EDGES) break;
      const next = edge.sourceId === current ? edge.targetId : edge.sourceId;
      if (!distance.has(next)) { if (distance.size >= AGENT_GRAPH_MAX_NODES) break; distance.set(next, depth + 1); queue.push(next); }
    }
  }
  return { contentLocale: locale, truncated: distance.size >= AGENT_GRAPH_MAX_NODES || edges.size >= AGENT_GRAPH_MAX_EDGES,
    limits: { maxDepth: AGENT_GRAPH_MAX_DEPTH, maxNodes: AGENT_GRAPH_MAX_NODES, maxEdges: AGENT_GRAPH_MAX_EDGES },
    nodes: [...distance].map(([id, depth]) => ({ ...snapshot.conceptById.get(id)!, depth })),
    edges: [...edges.values()].filter((e) => distance.has(e.sourceId) && distance.has(e.targetId)).map((e) => ({ ...e, type: snapshot.types.get(e.typeCode) })), };
}

export async function agentSearch(db: Kysely<Database>, q: string, locale: SupportedLocale, limit: number) {
  const result = await sql<{ type: string; id: string; slug: string; title: string; summary: string | null; space: string | null; area: string | null }>`
    WITH all_items AS (
      SELECT 'concept' type, c.id, c.slug, CASE WHEN ${locale}='en' AND t.status IN ('published','manual','reviewed') THEN t.name ELSE cv.name END title,
        CASE WHEN ${locale}='en' AND t.status IN ('published','manual','reviewed') THEN t.summary ELSE cv.summary END summary, ks.code space, NULL::text area
      FROM concept c JOIN concept_head h ON h.concept_id=c.id JOIN concept_version cv ON cv.id=h.current_version_id JOIN knowledge_space ks ON ks.id=c.knowledge_space_id LEFT JOIN concept_version_translation t ON t.concept_version_id=cv.id AND t.locale=${locale} WHERE cv.status='published'
      UNION ALL SELECT 'route', lp.id, lp.slug, CASE WHEN ${locale}='en' AND pt.status IN ('published','manual','reviewed') THEN pt.title ELSE pv.title END, CASE WHEN ${locale}='en' AND pt.status IN ('published','manual','reviewed') THEN pt.description ELSE pv.description END, ks.code, d.code FROM learning_path lp JOIN learning_path_head ph ON ph.path_id=lp.id JOIN learning_path_version pv ON pv.id=ph.current_version_id JOIN domain d ON d.id=lp.domain_id JOIN knowledge_space ks ON ks.id=d.knowledge_space_id LEFT JOIN learning_path_version_translation pt ON pt.path_version_id=pv.id AND pt.locale=${locale} WHERE pv.status='published'
      UNION ALL SELECT 'area', d.id, d.code, d.name, d.description, ks.code, d.code FROM domain d JOIN knowledge_space ks ON ks.id=d.knowledge_space_id
      UNION ALL SELECT 'space', ks.id, ks.code, ks.name, ks.description, ks.code, NULL FROM knowledge_space ks)
    SELECT * FROM all_items WHERE lower(title) LIKE '%'||lower(${q})||'%' OR lower(slug) LIKE '%'||lower(${q})||'%' OR lower(coalesce(summary,'')) LIKE '%'||lower(${q})||'%' ORDER BY CASE WHEN lower(title)=lower(${q}) THEN 0 WHEN lower(title) LIKE lower(${q})||'%' THEN 1 ELSE 2 END, title LIMIT ${limit}
  `.execute(db);
  return { query: q, contentLocale: locale, results: result.rows };
}

export async function getAgentRoute(db: Kysely<Database>, slug: string, locale: SupportedLocale) { return getLearningPathBySlug(db, slug, locale); }
