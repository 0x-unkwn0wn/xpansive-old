import { orientedLinks } from "./traversal.js";
import type { GraphSnapshot, SnapshotConcept } from "./types.js";

export const ADAPTIVE_MAX_IDS = 500;
export const ADAPTIVE_MAX_DEPTH = 12;
export const ADAPTIVE_MAX_VISITED = 2_000;

export type LocalLearningState = "unknown" | "learning" | "understood";

export interface AdaptiveStep {
  concept: SnapshotConcept;
  localState: LocalLearningState;
  reason: { type: "prerequisite" | "target"; requiredByConceptId: string | null };
}

export interface AdaptivePathResult {
  target: SnapshotConcept;
  steps: AdaptiveStep[];
  cycles: string[][];
  truncated: boolean;
}

/** Ruta efímera y determinista sobre dependencias publicadas. */
export function buildAdaptivePath(
  snapshot: GraphSnapshot,
  targetId: string,
  understoodIds: ReadonlySet<string>,
  learningIds: ReadonlySet<string>,
  limits: { maxDepth?: number; maxVisited?: number } = {},
): AdaptivePathResult {
  const target = snapshot.conceptById.get(targetId);
  if (target === undefined) throw new Error("target_not_found");
  const maxDepth = Math.min(limits.maxDepth ?? ADAPTIVE_MAX_DEPTH, ADAPTIVE_MAX_DEPTH);
  const maxVisited = Math.min(limits.maxVisited ?? ADAPTIVE_MAX_VISITED, ADAPTIVE_MAX_VISITED);
  const discovered = new Set<string>();
  const dependencyOf = new Map<string, string>();
  const state = new Map<string, 0 | 1 | 2>();
  const order: string[] = [];
  const cycles: string[][] = [];
  let truncated = false;

  const visit = (id: string, depth: number, stack: string[]): void => {
    if (depth > maxDepth || discovered.size >= maxVisited) { truncated = true; return; }
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      const start = stack.indexOf(id);
      cycles.push([...stack.slice(Math.max(0, start)), id]);
      return;
    }
    state.set(id, 1);
    discovered.add(id);
    const links = orientedLinks(snapshot, id, "dependencies", "down")
      .filter((link) => snapshot.conceptById.has(link.conceptId))
      .sort((a, b) => {
        const ac = snapshot.conceptById.get(a.conceptId)!;
        const bc = snapshot.conceptById.get(b.conceptId)!;
        return ac.slug.localeCompare(bc.slug) || ac.id.localeCompare(bc.id);
      });
    for (const link of links) {
      if (!dependencyOf.has(link.conceptId)) dependencyOf.set(link.conceptId, id);
      visit(link.conceptId, depth + 1, [...stack, id]);
    }
    state.set(id, 2);
    order.push(id);
  };
  visit(targetId, 0, []);

  const steps = order.flatMap((id): AdaptiveStep[] => {
    if (understoodIds.has(id)) return [];
    const concept = snapshot.conceptById.get(id);
    if (concept === undefined) return [];
    return [{
      concept,
      localState: learningIds.has(id) ? "learning" : "unknown",
      reason: id === targetId
        ? { type: "target", requiredByConceptId: null }
        : { type: "prerequisite", requiredByConceptId: dependencyOf.get(id) ?? targetId },
    }];
  });
  cycles.sort((a, b) => a.join(">").localeCompare(b.join(">")));
  return { target, steps, cycles, truncated };
}
