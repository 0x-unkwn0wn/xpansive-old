import type { LearningPathDifficulty, LearningPathProficiency, LearningPathStatus, LearningPathType } from "../db/schema.js";
import { BadRequestError } from "../lib/errors.js";
import { asObject, rejectUnknownKeys, requireEnum, requireSlug, requireString, requireUuid } from "../lib/parse.js";
import { LEARNING_PATH_CONCEPT_ROLES, LEARNING_PATH_STATUSES, LEARNING_PATH_TYPES, type ReplacementBlock, type ReplacementPathEdge } from "./learningPaths.js";

export interface PathPayload {
  domain: string;
  slug: string;
  title: string;
  description: string;
  difficulty: LearningPathDifficulty;
  type: LearningPathType;
  estimatedMinutes: number;
  prerequisites: string[];
  learningOutcome: string;
  prerequisiteConcepts: Array<{ conceptId: string; required: boolean }>;
  objectives: Array<{ code: string; title: string; description: string; conceptIds: string[] }>;
  outcomes: Array<{ conceptId: string; proficiency: LearningPathProficiency }>;
  selection: { priority: number; goalCodes: string[] };
  alternatives: Array<{ pathId: string; relationship: "substitutable" | "complementary"; goalCodes: string[]; rationale: string }>;
  status: LearningPathStatus;
  blocks: ReplacementBlock[];
  edges: PathEdgeInput[];
}

export type PathEdgeInput = ReplacementPathEdge;

function text(obj: Record<string, unknown>, key: string, max: number): string {
  const value = obj[key];
  if (typeof value !== "string") throw new BadRequestError(`"${key}" debe ser texto.`);
  if (value.length > max) throw new BadRequestError(`"${key}" no puede pasar de ${max} caracteres.`);
  return value.trim();
}

export function parsePathPayload(raw: unknown): PathPayload {
  const body = asObject(raw, "payload");
  rejectUnknownKeys(body, ["domain", "slug", "title", "description", "difficulty", "type", "estimatedMinutes", "prerequisites", "learningOutcome", "prerequisiteConcepts", "objectives", "outcomes", "selection", "alternatives", "status", "blocks", "edges"], "payload");
  if (!Array.isArray(body["blocks"])) throw new BadRequestError('"blocks" debe ser una lista.');
  const blocks = body["blocks"].map((rawBlock, index) => {
    const block = asObject(rawBlock, `blocks[${index}]`);
    rejectUnknownKeys(block, ["position", "title", "intro", "concepts"], `blocks[${index}]`);
    if (!Array.isArray(block["concepts"])) throw new BadRequestError(`"blocks[${index}].concepts" debe ser una lista.`);
    return {
      position: index + 1,
      title: requireString(block, "title", { max: 180 }),
      intro: text(block, "intro", 900),
      concepts: block["concepts"].map((rawConcept, conceptIndex) => {
        const concept = asObject(rawConcept, `blocks[${index}].concepts[${conceptIndex}]`);
        rejectUnknownKeys(concept, ["conceptId", "role", "context", "required"], `blocks[${index}].concepts[${conceptIndex}]`);
        const required = concept["required"];
        if (required !== undefined && typeof required !== "boolean") throw new BadRequestError('"required" debe ser booleano.');
        return {
          conceptId: requireUuid(concept["conceptId"], "conceptId"),
          role: requireEnum(concept, "role", LEARNING_PATH_CONCEPT_ROLES),
          context: concept["context"] === undefined ? "" : text(concept, "context", 600),
          required: required ?? true,
        };
      }),
    };
  });
  const estimatedMinutes = body["estimatedMinutes"] ?? 60;
  if (!Number.isInteger(estimatedMinutes) || Number(estimatedMinutes) < 1 || Number(estimatedMinutes) > 10000) {
    throw new BadRequestError('"estimatedMinutes" debe ser un entero entre 1 y 10000.');
  }
  const prerequisites = body["prerequisites"] ?? [];
  if (!Array.isArray(prerequisites) || prerequisites.length > 12 || prerequisites.some((item) => typeof item !== "string" || item.trim().length === 0 || item.length > 160)) {
    throw new BadRequestError('"prerequisites" debe contener como maximo 12 textos breves.');
  }
  const difficulty = body["difficulty"] ?? "beginner";
  if (!["beginner", "intermediate", "advanced"].includes(String(difficulty))) {
    throw new BadRequestError('"difficulty" no es valido.');
  }
  const pathType = body["type"] ?? "main";
  if (!LEARNING_PATH_TYPES.includes(pathType as LearningPathType)) {
    throw new BadRequestError('"type" no es valido.');
  }
  const rawPrerequisites = body["prerequisiteConcepts"] ?? [];
  if (!Array.isArray(rawPrerequisites) || rawPrerequisites.length > 100) throw new BadRequestError('"prerequisiteConcepts" debe ser una lista de hasta 100 elementos.');
  const prerequisiteConcepts = rawPrerequisites.map((raw, index) => {
    const item = asObject(raw, `prerequisiteConcepts[${index}]`); rejectUnknownKeys(item, ["conceptId", "required"], `prerequisiteConcepts[${index}]`);
    if (item["required"] !== undefined && typeof item["required"] !== "boolean") throw new BadRequestError('"required" debe ser booleano.');
    return { conceptId: requireUuid(item["conceptId"], "conceptId"), required: item["required"] !== false };
  });
  const rawObjectives = body["objectives"] ?? [];
  if (!Array.isArray(rawObjectives) || rawObjectives.length > 50) throw new BadRequestError('"objectives" debe ser una lista de hasta 50 elementos.');
  const objectives = rawObjectives.map((raw, index) => {
    const item = asObject(raw, `objectives[${index}]`); rejectUnknownKeys(item, ["code", "title", "description", "conceptIds"], `objectives[${index}]`);
    if (!Array.isArray(item["conceptIds"]) || item["conceptIds"].length === 0 || item["conceptIds"].length > 100) throw new BadRequestError('Cada objetivo debe cubrir entre 1 y 100 conceptos.');
    return { code: requireSlug(item, "code"), title: requireString(item, "title", { max: 180 }), description: item["description"] === undefined ? "" : text(item, "description", 1000), conceptIds: item["conceptIds"].map((id) => requireUuid(id, "conceptId")) };
  });
  const rawOutcomes = body["outcomes"] ?? [];
  if (!Array.isArray(rawOutcomes) || rawOutcomes.length > 500) throw new BadRequestError('"outcomes" debe ser una lista de hasta 500 elementos.');
  const proficiencies = ["awareness", "understanding", "application", "mastery"] as const;
  const outcomes = rawOutcomes.map((raw, index) => { const item = asObject(raw, `outcomes[${index}]`); rejectUnknownKeys(item, ["conceptId", "proficiency"], `outcomes[${index}]`); return { conceptId: requireUuid(item["conceptId"], "conceptId"), proficiency: requireEnum(item, "proficiency", proficiencies) }; });
  const rawSelection = body["selection"] === undefined ? {} : asObject(body["selection"], "selection");
  rejectUnknownKeys(rawSelection, ["priority", "goalCodes"], "selection");
  const priority = rawSelection["priority"] ?? 100;
  if (!Number.isInteger(priority) || Number(priority) < 0 || Number(priority) > 1000) throw new BadRequestError('"selection.priority" debe ser un entero entre 0 y 1000.');
  const parseGoalCodes = (raw: unknown, path: string): string[] => {
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || raw.length > 20) throw new BadRequestError(`"${path}" debe ser una lista de hasta 20 códigos.`);
    const codes = raw.map((value) => requireSlug({ value }, "value"));
    if (new Set(codes).size !== codes.length) throw new BadRequestError(`"${path}" no admite duplicados.`);
    return codes;
  };
  const selection = { priority: Number(priority), goalCodes: parseGoalCodes(rawSelection["goalCodes"], "selection.goalCodes") };
  const rawAlternatives = body["alternatives"] ?? [];
  if (!Array.isArray(rawAlternatives) || rawAlternatives.length > 50) throw new BadRequestError('"alternatives" debe ser una lista de hasta 50 elementos.');
  const relationships = ["substitutable", "complementary"] as const;
  const alternatives = rawAlternatives.map((raw, index) => { const item = asObject(raw, `alternatives[${index}]`); rejectUnknownKeys(item, ["pathId", "relationship", "goalCodes", "rationale"], `alternatives[${index}]`); return { pathId: requireUuid(item["pathId"], "pathId"), relationship: requireEnum(item, "relationship", relationships), goalCodes: parseGoalCodes(item["goalCodes"], `alternatives[${index}].goalCodes`), rationale: item["rationale"] === undefined ? "" : text(item, "rationale", 1000) }; });
  const rawEdges = body["edges"] ?? [];
  if (!Array.isArray(rawEdges) || rawEdges.length > 500) throw new BadRequestError('"edges" debe ser una lista de hasta 500 elementos.');
  const edgeKinds = ["sequence", "prerequisite", "alternative"] as const;
  const endpoint = (raw: unknown, path: string) => {
    const value = asObject(raw, path); rejectUnknownKeys(value, ["block", "item"], path);
    const block = value["block"]; const item = value["item"];
    if (!Number.isInteger(block) || !Number.isInteger(item) || Number(block) < 1 || Number(item) < 1 || blocks[Number(block) - 1]?.concepts[Number(item) - 1] === undefined) {
      throw new BadRequestError(`"${path}" no identifica un elemento de la ruta.`);
    }
    return { block: Number(block), item: Number(item) };
  };
  const edges = rawEdges.map((raw, index) => {
    const item = asObject(raw, `edges[${index}]`); rejectUnknownKeys(item, ["source", "target", "kind", "required", "label"], `edges[${index}]`);
    const source = endpoint(item["source"], `edges[${index}].source`); const target = endpoint(item["target"], `edges[${index}].target`);
    if (source.block === target.block && source.item === target.item) throw new BadRequestError("Una arista pedagógica no puede apuntar al mismo elemento.");
    if (item["required"] !== undefined && typeof item["required"] !== "boolean") throw new BadRequestError('"required" debe ser booleano.');
    return { source, target, kind: requireEnum(item, "kind", edgeKinds), required: item["required"] !== false, label: item["label"] === undefined ? "" : text(item, "label", 240) };
  });
  return {
    domain: requireString(body, "domain", { max: 40 }),
    slug: requireSlug(body, "slug"),
    title: requireString(body, "title", { max: 180 }),
    description: text(body, "description", 5000),
    difficulty: difficulty as LearningPathDifficulty,
    type: pathType as LearningPathType,
    estimatedMinutes: Number(estimatedMinutes),
    prerequisites: prerequisites.map((item) => String(item).trim()),
    learningOutcome: body["learningOutcome"] === undefined ? "" : text(body, "learningOutcome", 800),
    prerequisiteConcepts, objectives, outcomes, selection, alternatives, edges,
    status: requireEnum(body, "status", LEARNING_PATH_STATUSES),
    blocks,
  };
}
