import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import { NotFoundError } from "../lib/errors.js";
import type { SupportedLocale } from "../translation/locale.js";
import { loadGraphSnapshot } from "../graph/snapshot.js";

const DIFFICULTY = { beginner: 0, intermediate: 1, advanced: 2 } as const;

export async function selectLearningPath(db: Kysely<Database>, input: { targetConceptId: string; knownConceptIds: string[]; goal?: string }, locale: SupportedLocale) {
  const graph = await loadGraphSnapshot(db, locale);
  const resolve = (key: string) => graph.conceptById.get(key) ?? graph.conceptBySlug.get(key);
  const target = resolve(input.targetConceptId);
  if (!target) throw new NotFoundError("El concepto objetivo no existe o no está publicado.");
  const known = input.knownConceptIds.map(resolve);
  const unknown = input.knownConceptIds.filter((_, index) => known[index] === undefined);
  if (unknown.length) throw new NotFoundError("Hay conceptos conocidos inexistentes o no publicados.", { conceptIds: unknown });
  const knownIds = new Set(known.map((item) => item!.id));

  const routes = await db.selectFrom("learning_path as p").innerJoin("learning_path_head as h", "h.path_id", "p.id")
    .innerJoin("learning_path_version as v", "v.id", "h.current_version_id").innerJoin("learning_path_outcome as o", "o.path_version_id", "v.id")
    .innerJoin("domain as d", "d.id", "p.domain_id")
    .select(["p.id", "p.slug", "v.id as versionId", "v.title", "v.description", "v.difficulty", "v.estimated_minutes as estimatedMinutes", "v.selection_priority as priority", "v.goal_codes as goalCodes", "o.proficiency", "d.code as areaCode", "d.name as areaName"])
    .where("o.concept_id", "=", target.id).where("v.status", "=", "published").execute();

  const versionIds = routes.map((route) => route.versionId);
  const prerequisites = versionIds.length ? await db.selectFrom("learning_path_prerequisite as p").innerJoin("concept as c", "c.id", "p.concept_id").innerJoin("concept_head as h", "h.concept_id", "c.id").innerJoin("concept_version as v", "v.id", "h.current_version_id")
    .select(["p.path_version_id as versionId", "c.id", "c.slug", "v.name", "p.required"]).where("p.path_version_id", "in", versionIds).execute() : [];
  const alternatives = versionIds.length ? await db.selectFrom("learning_path_alternative as a").innerJoin("learning_path as p", "p.id", "a.alternative_path_id").select(["a.path_version_id as versionId", "p.id as pathId", "p.slug", "a.relationship", "a.goal_codes as goalCodes", "a.rationale"]).where("a.path_version_id", "in", versionIds).execute() : [];

  const candidates = routes.map((route) => {
    const required = prerequisites.filter((item) => item.versionId === route.versionId && item.required);
    const recommended = prerequisites.filter((item) => item.versionId === route.versionId && !item.required);
    const missingRequired = required.filter((item) => !knownIds.has(item.id));
    const missingRecommended = recommended.filter((item) => !knownIds.has(item.id));
    const goalMatch = input.goal === undefined || route.goalCodes.length === 0 || route.goalCodes.includes(input.goal);
    return { route: { id: route.id, slug: route.slug, title: route.title, description: route.description, area: { code: route.areaCode, name: route.areaName }, difficulty: route.difficulty, estimatedMinutes: route.estimatedMinutes }, targetOutcome: { concept: target, proficiency: route.proficiency }, applicable: missingRequired.length === 0 && goalMatch, goalMatch, goals: route.goalCodes, priority: route.priority, missingRequired, missingRecommended, alternatives: alternatives.filter((item) => item.versionId === route.versionId).map(({ versionId: _, ...item }) => item), rank: { missingRequired: missingRequired.length, goalPenalty: goalMatch ? 0 : 1, editorialPriority: route.priority, duration: route.estimatedMinutes, difficulty: DIFFICULTY[route.difficulty] } };
  }).sort((a, b) => a.rank.missingRequired - b.rank.missingRequired || a.rank.goalPenalty - b.rank.goalPenalty || a.rank.editorialPriority - b.rank.editorialPriority || a.rank.duration - b.rank.duration || a.rank.difficulty - b.rank.difficulty || a.route.slug.localeCompare(b.route.slug));

  const selected = candidates.find((candidate) => candidate.applicable) ?? null;
  return { contentLocale: locale, target, knownConcepts: known, goal: input.goal ?? null, selected, candidates,
    policy: ["target outcome must be explicitly declared", "all required prerequisite concepts must be known", "requested goal must match unless route is general", "lower editorial priority wins", "shorter duration wins", "lower difficulty wins", "slug provides stable final tie-break"],
    deterministic: true };
}
