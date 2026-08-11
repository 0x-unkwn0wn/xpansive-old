import type { Kysely } from "kysely";
import type { Database, LearningPathAlternativeRelationship, LearningPathProficiency } from "../db/schema.js";

export interface StructuredPathPedagogy {
  prerequisiteConcepts: Array<{ conceptId: string; required: boolean }>;
  objectives: Array<{ code: string; title: string; description: string; conceptIds: string[] }>;
  outcomes: Array<{ conceptId: string; proficiency: LearningPathProficiency }>;
  selection: { priority: number; goalCodes: string[] };
  alternatives: Array<{ pathId: string; relationship: LearningPathAlternativeRelationship; goalCodes: string[]; rationale: string }>;
}

export async function savePathPedagogy(db: Kysely<Database>, versionId: string, data: StructuredPathPedagogy): Promise<void> {
  if (data.prerequisiteConcepts.length) await db.insertInto("learning_path_prerequisite").values(data.prerequisiteConcepts.map((item) => ({ path_version_id: versionId, concept_id: item.conceptId, required: item.required }))).execute();
  for (const [index, objective] of data.objectives.entries()) {
    const saved = await db.insertInto("learning_path_objective").values({ path_version_id: versionId, code: objective.code, title: objective.title, description: objective.description, position: index + 1 }).returning("id").executeTakeFirstOrThrow();
    await db.insertInto("learning_path_objective_concept").values(objective.conceptIds.map((conceptId) => ({ objective_id: saved.id, concept_id: conceptId }))).execute();
  }
  if (data.outcomes.length) await db.insertInto("learning_path_outcome").values(data.outcomes.map((item) => ({ path_version_id: versionId, concept_id: item.conceptId, proficiency: item.proficiency }))).execute();
  if (data.alternatives.length) await db.insertInto("learning_path_alternative").values(data.alternatives.map((item) => ({ path_version_id: versionId, alternative_path_id: item.pathId, relationship: item.relationship, goal_codes: item.goalCodes, rationale: item.rationale }))).execute();
}

export async function loadPathPedagogy(db: Kysely<Database>, versionId: string) {
  const [version, prerequisites, objectives, objectiveConcepts, outcomes, alternatives] = await Promise.all([
    db.selectFrom("learning_path_version").select(["selection_priority as priority", "goal_codes as goalCodes"]).where("id", "=", versionId).executeTakeFirstOrThrow(),
    db.selectFrom("learning_path_prerequisite as p").innerJoin("concept as c", "c.id", "p.concept_id").innerJoin("concept_head as h", "h.concept_id", "c.id").innerJoin("concept_version as v", "v.id", "h.current_version_id").select(["c.id", "c.slug", "v.name", "p.required"]).where("p.path_version_id", "=", versionId).orderBy("v.name").execute(),
    db.selectFrom("learning_path_objective").select(["id", "code", "title", "description", "position"]).where("path_version_id", "=", versionId).orderBy("position").execute(),
    db.selectFrom("learning_path_objective_concept as oc").innerJoin("learning_path_objective as o", "o.id", "oc.objective_id").innerJoin("concept as c", "c.id", "oc.concept_id").innerJoin("concept_head as h", "h.concept_id", "c.id").innerJoin("concept_version as v", "v.id", "h.current_version_id").select(["oc.objective_id as objectiveId", "c.id", "c.slug", "v.name"]).where("o.path_version_id", "=", versionId).execute(),
    db.selectFrom("learning_path_outcome as o").innerJoin("concept as c", "c.id", "o.concept_id").innerJoin("concept_head as h", "h.concept_id", "c.id").innerJoin("concept_version as v", "v.id", "h.current_version_id").select(["c.id", "c.slug", "v.name", "o.proficiency"]).where("o.path_version_id", "=", versionId).orderBy("v.name").execute(),
    db.selectFrom("learning_path_alternative as a").innerJoin("learning_path as p", "p.id", "a.alternative_path_id").innerJoin("learning_path_head as h", "h.path_id", "p.id").innerJoin("learning_path_version as v", "v.id", "h.current_version_id").select(["p.id as pathId", "p.slug", "v.title", "a.relationship", "a.goal_codes as goalCodes", "a.rationale"]).where("a.path_version_id", "=", versionId).orderBy("p.slug").execute(),
  ]);
  return { selection: version, alternatives, prerequisiteConcepts: prerequisites, objectives: objectives.map((objective) => ({ ...objective, concepts: objectiveConcepts.filter((item) => item.objectiveId === objective.id).map(({ objectiveId: _, ...concept }) => concept) })), outcomes };
}
