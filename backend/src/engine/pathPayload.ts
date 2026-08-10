import type { LearningPathDifficulty, LearningPathStatus, LearningPathType } from "../db/schema.js";
import { BadRequestError } from "../lib/errors.js";
import { asObject, rejectUnknownKeys, requireEnum, requireSlug, requireString, requireUuid } from "../lib/parse.js";
import { LEARNING_PATH_CONCEPT_ROLES, LEARNING_PATH_STATUSES, LEARNING_PATH_TYPES, type ReplacementBlock } from "./learningPaths.js";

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
  status: LearningPathStatus;
  blocks: ReplacementBlock[];
}

function text(obj: Record<string, unknown>, key: string, max: number): string {
  const value = obj[key];
  if (typeof value !== "string") throw new BadRequestError(`"${key}" debe ser texto.`);
  if (value.length > max) throw new BadRequestError(`"${key}" no puede pasar de ${max} caracteres.`);
  return value.trim();
}

export function parsePathPayload(raw: unknown): PathPayload {
  const body = asObject(raw, "payload");
  rejectUnknownKeys(body, ["domain", "slug", "title", "description", "difficulty", "type", "estimatedMinutes", "prerequisites", "learningOutcome", "status", "blocks"], "payload");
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
    status: requireEnum(body, "status", LEARNING_PATH_STATUSES),
    blocks,
  };
}
