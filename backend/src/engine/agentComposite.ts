import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { SupportedLocale } from "../translation/locale.js";
import { BadRequestError, NotFoundError } from "../lib/errors.js";
import { loadGraphSnapshot } from "../graph/snapshot.js";
import { centralityTable } from "../graph/metrics.js";
import { foundationDistance } from "../graph/traversal.js";
import { getLearningPathBySlug } from "./learningPaths.js";
import { selectLearningPath } from "./learningPathSelection.js";
import { getAgentConceptContext } from "./agentAccess.js";

export const AGENT_MAX_RESOLVE_TERMS = 50;
export const AGENT_MAX_BATCH_CONCEPTS = 50;
export const AGENT_MAX_COMPARISON_CONCEPTS = 10;
export const AGENT_MAX_ROUTES = 20;
export const AGENT_MAX_EVIDENCE = 100;

type CompactConcept = { id: string; slug: string; title: string; summary: string | null; kind: { code: string; label: string } | null };
type Resolution = { term: string; status: "resolved"; concept: CompactConcept; matchedBy: string; matchedValue: string; exact: true } | { term: string; status: "ambiguous"; candidates: Array<CompactConcept & { matchedBy: string; matchedValue: string }> } | { term: string; status: "unresolved" };
type PlanEvidence = { type: "relation"; source: "explicit_relation"; relation: string; relationId: string } | { type: "route_order"; source: "derived_from_route_order"; route: string; fromBlock: number; toBlock: number };
type CatalogItem = { concept: CompactConcept; aliases: string[] };
const catalogCache = new Map<string, { revision: string; items: CatalogItem[] }>();

function normalized(value: string): string {
  return value.normalize("NFKD").replace(/\p{Diacritic}/gu, "").trim().toLocaleLowerCase();
}

async function conceptCatalog(db: Kysely<Database>, locale: SupportedLocale, revision?: string): Promise<{ items: CatalogItem[]; cacheHit: boolean }> {
  const cached = catalogCache.get(locale);
  if (revision !== undefined && cached?.revision === revision) return { items: cached.items, cacheHit: true };
  const rows = await db.selectFrom("concept as c").innerJoin("concept_head as h", "h.concept_id", "c.id")
    .innerJoin("concept_version as v", "v.id", "h.current_version_id").leftJoin("concept_kind as k", "k.id", "v.kind_id")
    .leftJoin("concept_version_translation as t", (join) => join.onRef("t.concept_version_id", "=", "v.id").on("t.locale", "=", locale))
    .select(["c.id", "c.slug", "v.name", "v.aliases", "v.summary", "k.code as kindCode", "k.label as kindLabel", "t.name as translatedName", "t.aliases as translatedAliases", "t.summary as translatedSummary", "t.status as translationStatus"])
    .where("v.status", "=", "published").execute();
  const items = rows.map((row) => {
    const translated = locale !== "es" && row.translationStatus !== null && ["published", "manual", "reviewed"].includes(row.translationStatus);
    return { concept: { id: row.id, slug: row.slug, title: translated ? row.translatedName! : row.name, summary: translated ? row.translatedSummary : row.summary, kind: row.kindCode === null ? null : { code: row.kindCode, label: row.kindLabel! } }, aliases: translated ? (row.translatedAliases ?? []) : row.aliases };
  });
  if (revision !== undefined) catalogCache.set(locale, { revision, items });
  return { items, cacheHit: false };
}

export async function resolveAgentConcepts(db: Kysely<Database>, terms: string[], locale: SupportedLocale) {
  if (terms.length > AGENT_MAX_RESOLVE_TERMS) throw new BadRequestError(`Se admiten hasta ${AGENT_MAX_RESOLVE_TERMS} términos.`);
  const graph = await loadGraphSnapshot(db, locale); const catalog = await conceptCatalog(db, locale, graph.revision);
  const resolutions: Resolution[] = terms.map((term) => {
    const key = normalized(term);
    const matches = catalog.items.flatMap((item) => {
      const fields = [{ value: item.concept.id, matchedBy: "id" }, { value: item.concept.slug, matchedBy: "slug" }, { value: item.concept.title, matchedBy: "localized_title" }, ...item.aliases.map((value) => ({ value, matchedBy: "alias" }))];
      const match = fields.find((field) => normalized(field.value) === key); return match === undefined ? [] : [{ ...item, ...match }];
    }).sort((a, b) => ["id", "slug", "localized_title", "alias"].indexOf(a.matchedBy) - ["id", "slug", "localized_title", "alias"].indexOf(b.matchedBy));
    const candidates = [...new Map(matches.map((item) => [item.concept.id, item])).values()];
    return candidates.length === 1 ? { term, status: "resolved", concept: candidates[0]!.concept, matchedBy: candidates[0]!.matchedBy, matchedValue: candidates[0]!.value, exact: true } : candidates.length > 1 ? { term, status: "ambiguous", candidates: candidates.map((item) => ({ ...item.concept, matchedBy: item.matchedBy, matchedValue: item.value })) } : { term, status: "unresolved" };
  });
  return { contentLocale: locale, resolved: resolutions.filter((r) => r.status === "resolved"), ambiguous: resolutions.filter((r) => r.status === "ambiguous"), unresolved: resolutions.filter((r) => r.status === "unresolved"), limits: { maxTerms: AGENT_MAX_RESOLVE_TERMS }, cache: { hit: catalog.cacheHit, revision: graph.revision }, semantics: { matching: "exact normalized match against stable id, slug, localized title, and editorial aliases; no AI equivalences" } };
}

export async function getAgentConcepts(db: Kysely<Database>, ids: string[], locale: SupportedLocale) {
  if (ids.length > AGENT_MAX_BATCH_CONCEPTS) throw new BadRequestError(`Se admiten hasta ${AGENT_MAX_BATCH_CONCEPTS} conceptos.`);
  const resolution = await resolveAgentConcepts(db, ids, locale);
  return { ...resolution, items: resolution.resolved.map((item) => item.concept) };
}

function orientedPrerequisite(graph: Awaited<ReturnType<typeof loadGraphSnapshot>>, conceptId: string) {
  return [...(graph.outgoing.get(conceptId) ?? []), ...(graph.incoming.get(conceptId) ?? [])].flatMap((edge) => {
    const type = graph.types.get(edge.typeCode)!; if (!type.inLearning) return [];
    const outgoing = edge.sourceId === conceptId;
    const down = (outgoing && type.direction === "forward") || (!outgoing && type.direction === "backward");
    if (!down) return [];
    return [{ conceptId: outgoing ? edge.targetId : edge.sourceId, edge, type }];
  });
}

export async function getLearningPlan(db: Kysely<Database>, input: { target: string; known: string[]; goal?: string }, locale: SupportedLocale) {
  const resolution = await resolveAgentConcepts(db, [input.target, ...input.known], locale);
  const targetResolution = [...resolution.resolved, ...resolution.ambiguous, ...resolution.unresolved].find((r) => r.term === input.target);
  if (targetResolution?.status !== "resolved") return { contentLocale: locale, targetResolution, resolvedKnownConcepts: resolution.resolved.filter((r) => r.term !== input.target), ambiguousKnownTerms: resolution.ambiguous.filter((r) => r.term !== input.target), unresolvedKnownTerms: resolution.unresolved.filter((r) => r.term !== input.target), status: "target_not_resolved", deterministic: true };
  const known = resolution.resolved.filter((r) => r.term !== input.target);
  const graph = await loadGraphSnapshot(db, locale); const catalog = await conceptCatalog(db, locale, graph.revision); const details = new Map(catalog.items.map((item) => [item.concept.id, item.concept])); const knownIds = new Set(known.map((r) => r.concept.id));
  const found = new Map<string, { distance: number; evidence: PlanEvidence[] }>(); const queue = [{ id: targetResolution.concept.id, distance: 0 }]; const visited = new Set([targetResolution.concept.id]);
  while (queue.length && found.size < 100) { const current = queue.shift()!; for (const link of orientedPrerequisite(graph, current.id)) { if (visited.has(link.conceptId)) continue; visited.add(link.conceptId); const distance = current.distance + 1; found.set(link.conceptId, { distance, evidence: [{ type: "relation", source: "explicit_relation", relation: link.type.code, relationId: link.edge.id }] }); queue.push({ id: link.conceptId, distance }); } }
  const routeSelection = await selectLearningPath(db, { targetConceptId: targetResolution.concept.id, knownConceptIds: known.map((r) => r.concept.id), ...(input.goal ? { goal: input.goal } : {}) }, locale);
  const primaryRouteId = routeSelection.selected?.route.id ?? routeSelection.candidates[0]?.route.id;
  const targetUses = (graph.usageByConcept.get(targetResolution.concept.id) ?? []).filter((u) => u.route.status === "published");
  const primaryTargetUses = primaryRouteId === undefined ? [] : targetUses.filter((u) => u.route.id === primaryRouteId);
  for (const use of primaryTargetUses) for (const prior of graph.usageByRoute.get(use.route.id) ?? []) if (prior.block.position < use.block.position && !found.has(prior.conceptId)) found.set(prior.conceptId, { distance: use.block.position - prior.block.position, evidence: [{ type: "route_order", source: "derived_from_route_order", route: use.route.slug, fromBlock: prior.block.position, toBlock: use.block.position }] });
  const missing = [...found].filter(([id]) => !knownIds.has(id)).map(([id, info]) => ({ concept: details.get(id)!, reason: info.evidence.some((e) => e.type === "relation") ? "prerequisite" : "appears_earlier_in_route", distance: info.distance, evidence: info.evidence })).sort((a, b) => b.distance - a.distance || a.concept.title.localeCompare(b.concept.title));
  const alreadyCovered = [...found].filter(([id]) => knownIds.has(id)).map(([id]) => details.get(id)!);
  const recommendedOrder = missing.map((item, index) => { const signals = { explicitPrerequisite: item.evidence.some((e) => e.type === "relation") ? 50 : 0, primaryRouteOrder: item.evidence.some((e) => e.type === "route_order") ? 30 : 0, distance: Math.min(item.distance * 5, 20) }; return { position: index + 1, ...item, score: signals.explicitPrerequisite + signals.primaryRouteOrder + signals.distance, signals }; });
  return { contentLocale: locale, target: targetResolution.concept, explicitlyKnown: known, assumedCovered: [], coveragePolicy: "explicit_only", resolvedKnownConcepts: known, ambiguousKnownTerms: resolution.ambiguous.filter((r) => r.term !== input.target), unresolvedKnownTerms: resolution.unresolved.filter((r) => r.term !== input.target), alreadyCovered, missingPrerequisites: missing, recommendedOrder, relevantRoutes: routeSelection.candidates.slice(0, AGENT_MAX_ROUTES), selectedRoute: routeSelection.selected, primaryRoute: routeSelection.selected?.route ?? routeSelection.candidates[0]?.route ?? null, alternativeRoutes: routeSelection.candidates.filter((candidate) => candidate.route.id !== primaryRouteId).slice(0, AGENT_MAX_ROUTES - 1), evidence: { relations: missing.flatMap((m) => m.evidence).filter((e) => e.type === "relation").slice(0, AGENT_MAX_EVIDENCE), routes: targetUses.slice(0, AGENT_MAX_ROUTES).map((u) => ({ slug: u.route.slug, title: u.route.title, targetBlock: u.block.position, role: u.route.id === primaryRouteId ? "primary" : "alternative" })) }, semantics: { explicit: "stored graph relations and explicitlyKnown", derived: "route order and graph traversal", pedagogical: "recommendedOrder uses only the selected/best route for route-order evidence; alternatives remain separate", scoring: "deterministic sum of explicitPrerequisite, primaryRouteOrder, and capped graph distance" }, limits: { routes: AGENT_MAX_ROUTES, evidence: AGENT_MAX_EVIDENCE }, cache: { catalogHit: catalog.cacheHit, revision: graph.revision }, deterministic: true };
}

export async function compareAgentConcepts(db: Kysely<Database>, terms: string[], locale: SupportedLocale) {
  if (terms.length < 2 || terms.length > AGENT_MAX_COMPARISON_CONCEPTS) throw new BadRequestError(`La comparación requiere entre 2 y ${AGENT_MAX_COMPARISON_CONCEPTS} conceptos.`);
  const resolution = await resolveAgentConcepts(db, terms, locale); const concepts = resolution.resolved.map((r) => r.concept); const ids = new Set(concepts.map((c) => c.id)); const graph = await loadGraphSnapshot(db, locale);
  const relationships = graph.edges.filter((e) => ids.has(e.sourceId) && ids.has(e.targetId)).map((e) => ({ id: e.id, source: graph.conceptById.get(e.sourceId), target: graph.conceptById.get(e.targetId), type: graph.types.get(e.typeCode), sourceKind: "explicit" }));
  const neighborhoods = new Map(concepts.map((c) => [c.id, new Set([...(graph.outgoing.get(c.id) ?? []).map((e) => e.targetId), ...(graph.incoming.get(c.id) ?? []).map((e) => e.sourceId)])]));
  const sharedIds = concepts.length ? [...neighborhoods.get(concepts[0]!.id)!].filter((id) => concepts.every((c) => neighborhoods.get(c.id)!.has(id))) : [];
  const routeSets = concepts.map((c) => new Set((graph.usageByConcept.get(c.id) ?? []).filter((u) => u.route.status === "published").map((u) => u.route.id))); const commonRouteIds = routeSets.length ? [...routeSets[0]!].filter((id) => routeSets.every((s) => s.has(id))) : [];
  return { contentLocale: locale, concepts, ambiguous: resolution.ambiguous, unresolved: resolution.unresolved, relationships, sharedRelationships: sharedIds.map((id) => ({ concept: graph.conceptById.get(id), connectedTo: concepts.map((c) => c.id), source: "derived_shared_neighbor" })), dependencies: concepts.map((c) => ({ concept: c, prerequisites: orientedPrerequisite(graph, c.id).map((l) => ({ concept: graph.conceptById.get(l.conceptId), relation: l.type.code, source: "explicit_relation" })) })), structuralDifferences: concepts.map((c) => ({ concept: c, relationCount: (graph.outgoing.get(c.id)?.length ?? 0) + (graph.incoming.get(c.id)?.length ?? 0), routeCount: graph.usageByConcept.get(c.id)?.filter((u) => u.route.status === "published").length ?? 0, foundationDistance: foundationDistance(graph, c.id) })), routesWhereAllAppear: commonRouteIds.slice(0, AGENT_MAX_ROUTES).map((id) => ({ route: graph.usageByRoute.get(id)![0]!.route, positions: concepts.map((c) => ({ conceptId: c.id, blocks: (graph.usageByRoute.get(id) ?? []).filter((u) => u.conceptId === c.id).map((u) => u.block.position) })) })), equivalencesOrAlternatives: relationships.filter((r) => r.type?.group === "equivalence" || r.type?.group === "comparison"), semantics: { relationships: "explicit", sharedRelationships: "derived common graph neighbors", positions: "derived from published route blocks" }, deterministic: true };
}

export async function analyzeAgentRoute(db: Kysely<Database>, slug: string, locale: SupportedLocale) {
  const [route, graph] = await Promise.all([getLearningPathBySlug(db, slug, locale), loadGraphSnapshot(db, locale)]); const catalog = await conceptCatalog(db, locale, graph.revision); if (route.status !== "published") throw new NotFoundError(`No existe la ruta publicada "${slug}".`); const details = new Map(catalog.items.map((item) => [item.concept.id, item.concept]));
  const ordered = route.blocks.flatMap((b) => b.concepts.map((c) => ({ ...c, block: { id: b.id, position: b.position, title: b.title } }))); const ids = new Set(ordered.map((c) => c.concept.id));
  const transitions = route.blocks.slice(1).map((block, index) => { const previous = route.blocks[index]!; const fromIds = new Set(previous.concepts.map((c) => c.concept.id)); const toIds = new Set(block.concepts.map((c) => c.concept.id)); const relations = graph.edges.filter((e) => (fromIds.has(e.sourceId) && toIds.has(e.targetId)) || (fromIds.has(e.targetId) && toIds.has(e.sourceId))).map((e) => ({ ...e, type: graph.types.get(e.typeCode), source: "explicit_relation" })); const fromNeighbors = new Set([...fromIds].flatMap((id) => [...(graph.outgoing.get(id) ?? []).map((e) => e.targetId), ...(graph.incoming.get(id) ?? []).map((e) => e.sourceId)])); const intermediaries = [...toIds].flatMap((id) => [...(graph.outgoing.get(id) ?? []).map((e) => e.targetId), ...(graph.incoming.get(id) ?? []).map((e) => e.sourceId)]).filter((id) => fromNeighbors.has(id) && !fromIds.has(id) && !toIds.has(id)); const fromDistance = Math.max(...[...fromIds].map((id) => foundationDistance(graph, id).level ?? 0)); const toDistance = Math.max(...[...toIds].map((id) => foundationDistance(graph, id).level ?? 0)); const findings = relations.length === 0 ? [{ rule: intermediaries.length ? "connected_only_through_intermediary" : "no_explicit_relation_between_consecutive_blocks", severity: intermediaries.length ? "info" : "warning", intermediaries: [...new Set(intermediaries)].map((id) => graph.conceptById.get(id)) }] : []; if (toDistance - fromDistance >= 3) findings.push({ rule: "foundation_distance_jump", severity: "warning", intermediaries: [] }); return { fromBlock: previous.position, toBlock: block.position, relations, foundationDistanceDelta: toDistance - fromDistance, findings, discontinuity: findings.some((finding) => finding.severity === "warning") }; });
  const table = centralityTable(graph); const concepts = ordered.map((item) => ({ ...item, concept: details.get(item.concept.id) ?? item.concept, structuralRole: table.roles.get(item.concept.id), foundationDistance: foundationDistance(graph, item.concept.id) }));
  const sharedWithRoutes = [...ids].flatMap((id) => (graph.usageByConcept.get(id) ?? []).filter((u) => u.route.status === "published" && u.route.slug !== slug).map((u) => ({ concept: graph.conceptById.get(id), route: u.route }))).slice(0, AGENT_MAX_EVIDENCE);
  return { contentLocale: locale, metadata: { id: route.id, slug: route.slug, title: route.title, description: route.description, area: route.domain, difficulty: route.difficulty, type: route.type, estimatedMinutes: route.estimatedMinutes, learningOutcome: route.learningOutcome }, prerequisites: route.prerequisiteConcepts, concepts, transitions, foundations: concepts.filter((c) => c.structuralRole === "foundational"), specialized: concepts.filter((c) => c.structuralRole === "specialized" || c.structuralRole === "peripheral"), sharedWithRoutes, discontinuities: transitions.filter((t) => t.discontinuity), cache: { catalogHit: catalog.cacheHit, revision: graph.revision }, semantics: { prerequisites: "explicit route metadata", transitions: "explicit graph relations", discontinuities: "deterministic signals based on direct edges, two-hop intermediaries, and foundation-distance jumps; not editorial judgments", structuralRole: "derived graph metrics" }, deterministic: true };
}

export async function getAgentAreaOverview(db: Kysely<Database>, area: string, locale: SupportedLocale) {
  const graph = await loadGraphSnapshot(db, locale); const catalog = await conceptCatalog(db, locale, graph.revision); const details = new Map(catalog.items.map((item) => [item.concept.id, item.concept])); const uses = graph.usage.filter((u) => u.route.status === "published" && u.domain.code === area); if (!uses.length) throw new NotFoundError(`No existe el área publicada "${area}" o no tiene rutas.`);
  const table = centralityTable(graph); const counts = new Map<string, number>(); uses.forEach((u) => counts.set(u.conceptId, (counts.get(u.conceptId) ?? 0) + 1)); const conceptIds = [...counts.keys()]; const routes = [...new Map(uses.map((u) => [u.route.id, u.route])).values()].slice(0, AGENT_MAX_ROUTES);
  const concepts = conceptIds.map((id) => ({ ...details.get(id)!, routePresence: counts.get(id), structuralRole: table.roles.get(id), foundationDistance: foundationDistance(graph, id) })).sort((a, b) => b.routePresence! - a.routePresence! || a.title.localeCompare(b.title));
  const edges = graph.edges.filter((e) => counts.has(e.sourceId) && counts.has(e.targetId)).slice(0, AGENT_MAX_EVIDENCE).map((e) => ({ ...e, type: graph.types.get(e.typeCode) }));
  return { contentLocale: locale, area: uses[0]!.domain, routes, concepts, foundations: concepts.filter((c) => c.structuralRole === "foundational"), hubs: concepts.filter((c) => c.structuralRole === "hub"), connectors: concepts.filter((c) => c.structuralRole === "connector"), specialized: concepts.filter((c) => c.structuralRole === "specialized" || c.structuralRole === "peripheral"), mostPresentInRoutes: concepts.slice(0, 20), mainRelations: edges, statistics: { routeCount: routes.length, conceptCount: concepts.length, relationCount: edges.length }, summarizedSubgraph: { nodes: concepts.slice(0, 50), edges }, limits: { routes: AGENT_MAX_ROUTES, subgraphNodes: 50, edges: AGENT_MAX_EVIDENCE }, semantics: { roles: "derived graph metrics", routePresence: "counted from published route membership", relations: "explicit" }, deterministic: true };
}

export async function getConceptLearningContext(db: Kysely<Database>, key: string, locale: SupportedLocale) {
  const [context, graph] = await Promise.all([getAgentConceptContext(db, key, locale), loadGraphSnapshot(db, locale)]); const catalog = await conceptCatalog(db, locale, graph.revision); const summaries = new Map(catalog.items.map((c) => [c.concept.id, c.concept])); const hydrate = (items: Array<{ id: string }>) => items.map((i) => summaries.get(i.id) ?? i); const table = centralityTable(graph); const previous = context.routes.flatMap((r) => (graph.usageByRoute.get(r.id) ?? []).filter((u) => u.block.position === r.position.block.position - 1).map((u) => summaries.get(u.conceptId)!));
  return { ...context, prerequisites: hydrate(context.prerequisites), dependencies: hydrate(context.dependencies), dependents: hydrate(context.dependents), relatedConcepts: hydrate(context.relatedConcepts), alternatives: hydrate(context.alternatives), previousConcepts: [...new Map(previous.map((c) => [c.id, c])).values()], nextConcepts: hydrate(context.nextConcepts), foundationDistance: foundationDistance(graph, context.concept.id), structuralRole: table.roles.get(context.concept.id), semantics: { ...context.semantics, previousConcepts: "derived only from preceding route blocks", foundationDistance: "derived from learning-oriented graph", structuralRole: "derived graph metrics" } };
}
