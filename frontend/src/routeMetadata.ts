import type { LearningPathSummary } from "./api/types.js";

export type LearningPathType = LearningPathSummary["type"];
export type LearningPathDifficulty = LearningPathSummary["difficulty"];

const TYPE_LABELS: Record<"es" | "en", Record<LearningPathType, string>> = {
  es: {
    fundamentals: "Fundamentos",
    main: "Principal",
    specialized: "Especializada",
    "cross-cutting": "Transversal",
    "practical-architectural": "Práctica / arquitectónica",
  },
  en: {
    fundamentals: "Fundamentals",
    main: "Main",
    specialized: "Specialized",
    "cross-cutting": "Cross-cutting",
    "practical-architectural": "Practical / architectural",
  },
};

const DIFFICULTY_LABELS: Record<"es" | "en", Record<LearningPathDifficulty, string>> = {
  es: { beginner: "Inicial", intermediate: "Intermedio", advanced: "Avanzado" },
  en: { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" },
};

export function routeTypeLabel(type: LearningPathType, locale: "es" | "en"): string {
  return TYPE_LABELS[locale][type];
}

export function routeDifficultyLabel(difficulty: LearningPathDifficulty, locale: "es" | "en"): string {
  return DIFFICULTY_LABELS[locale][difficulty];
}
