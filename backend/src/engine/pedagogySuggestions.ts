import type { Kysely } from "kysely";
import type { Database, LearningPathConceptRole } from "../db/schema.js";
import type { SupportedLocale } from "../translation/locale.js";
import { loadGraphSnapshot } from "../graph/snapshot.js";

export const PEDAGOGY_GOALS = [
  { code: "general", labelEs: "General", labelEn: "General" },
  { code: "backend", labelEs: "Backend", labelEn: "Backend" },
  { code: "networking", labelEs: "Redes", labelEn: "Networking" },
  { code: "security", labelEs: "Seguridad", labelEn: "Security" },
  { code: "operations", labelEs: "Operaciones", labelEn: "Operations" },
] as const;

export async function suggestPathPedagogy(db: Kysely<Database>, concepts: Array<{ conceptId: string; role: LearningPathConceptRole; required: boolean }>, locale: SupportedLocale) {
  const graph = await loadGraphSnapshot(db, locale); const routeIds = new Set(concepts.map((item) => item.conceptId));
  const prerequisites = new Map<string, { conceptId: string; slug: string; name: string; required: boolean; sources: string[] }>();
  for (const item of concepts) for (const edge of [...(graph.outgoing.get(item.conceptId) ?? []), ...(graph.incoming.get(item.conceptId) ?? [])]) {
    const type = graph.types.get(edge.typeCode); if (!type?.inLearning && !type?.inDependencies) continue;
    const outgoing = edge.sourceId === item.conceptId;
    const prerequisiteId = (outgoing && type.direction === "forward") || (!outgoing && type.direction === "backward") ? (outgoing ? edge.targetId : edge.sourceId) : null;
    if (!prerequisiteId || routeIds.has(prerequisiteId)) continue;
    const concept = graph.conceptById.get(prerequisiteId); if (!concept) continue;
    const current = prerequisites.get(prerequisiteId) ?? { conceptId: concept.id, slug: concept.slug, name: concept.name, required: type.inLearning, sources: [] };
    current.required ||= type.inLearning; current.sources.push(`${item.conceptId}:${type.code}:${type.inLearning ? "learning" : "dependency"}`); prerequisites.set(prerequisiteId, current);
  }
  const outcomes = concepts.map((item) => ({ conceptId: item.conceptId, proficiency: item.role === "support" ? "awareness" : "understanding", source: item.role === "support" ? "support role" : "primary role" }));
  const ids = [...routeIds];
  const alternatives = ids.length ? await db.selectFrom("learning_path_outcome as o").innerJoin("learning_path_version as v", "v.id", "o.path_version_id").innerJoin("learning_path_head as h", (join) => join.onRef("h.current_version_id", "=", "v.id").onRef("h.path_id", "=", "v.path_id")).innerJoin("learning_path as p", "p.id", "v.path_id")
    .select(["p.id as pathId", "p.slug", "v.title", (eb) => eb.fn.count<number>("o.concept_id").as("sharedOutcomes")]).where("o.concept_id", "in", ids).where("v.status", "=", "published").groupBy(["p.id", "p.slug", "v.title"]).orderBy("sharedOutcomes", "desc").limit(10).execute() : [];
  return { prerequisiteConcepts: [...prerequisites.values()], outcomes, alternativeCandidates: alternatives.map((item) => ({ ...item, sharedOutcomes: Number(item.sharedOutcomes), source: "shared explicit outcomes; equivalence is not inferred" })) };
}
