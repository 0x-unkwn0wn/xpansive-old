import { useSyncExternalStore } from "react";

export type ConceptLearningState = "learning" | "understood";
export interface LearningStateData { schema: "xpansive-learning-state"; version: 2; concepts: Record<string, ConceptLearningState>; trackedRouteIds: string[]; }
const KEY = "xpansive.learning-state";
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMPTY: LearningStateData = { schema: "xpansive-learning-state", version: 2, concepts: {}, trackedRouteIds: [] };
let cache: LearningStateData | null = null;
const listeners = new Set<() => void>();
function validConcepts(value: unknown): Record<string, ConceptLearningState> { if (value === null || typeof value !== "object") return {}; return Object.fromEntries(Object.entries(value).filter(([id, state]) => ID_RE.test(id) && (state === "learning" || state === "understood"))); }
function read(): LearningStateData {
  if (cache !== null) return cache;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Record<string, unknown> | null;
    if (parsed?.["schema"] !== EMPTY.schema) return cache = structuredClone(EMPTY);
    // v1 guardaba objetivos por concepto. Se conservan los estados, pero no se
    // convierten en rutas editoriales inexistentes: esa equivalencia sería falsa.
    if (parsed["version"] === 1) return cache = { ...EMPTY, concepts: validConcepts(parsed["concepts"]) };
    if (parsed["version"] !== 2) return cache = structuredClone(EMPTY);
    const trackedRouteIds = [...new Set((Array.isArray(parsed["trackedRouteIds"]) ? parsed["trackedRouteIds"] : []).filter((id): id is string => typeof id === "string" && ID_RE.test(id)))];
    return cache = { ...EMPTY, concepts: validConcepts(parsed["concepts"]), trackedRouteIds };
  } catch { return cache = structuredClone(EMPTY); }
}
function write(next: LearningStateData): void { cache = next; window.localStorage.setItem(KEY, JSON.stringify(next)); listeners.forEach((listener) => listener()); }
function update(mutator: (draft: LearningStateData) => void): void { const next = structuredClone(read()); mutator(next); write(next); }
export const learningStateStore = {
  getSnapshot: read, subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  getConceptState(id: string): ConceptLearningState | "unknown" { return read().concepts[id] ?? "unknown"; },
  setConceptState(id: string, state: ConceptLearningState) { if (ID_RE.test(id)) update((draft) => { draft.concepts[id] = state; }); },
  clearConceptState(id: string) { update((draft) => { delete draft.concepts[id]; }); }, getAllStates() { return { ...read().concepts }; },
  getUnderstoodConceptIds() { return Object.keys(read().concepts).filter((id) => read().concepts[id] === "understood"); },
  getLearningConceptIds() { return Object.keys(read().concepts).filter((id) => read().concepts[id] === "learning"); },
  trackRoute(id: string) { if (ID_RE.test(id)) update((draft) => { if (!draft.trackedRouteIds.includes(id)) draft.trackedRouteIds.push(id); }); },
  untrackRoute(id: string) { update((draft) => { draft.trackedRouteIds = draft.trackedRouteIds.filter((routeId) => routeId !== id); }); },
  isRouteTracked(id: string) { return read().trackedRouteIds.includes(id); }, resetForTests() { cache = null; },
};
if (typeof window !== "undefined") window.addEventListener("storage", (event) => { if (event.key === KEY) { cache = null; listeners.forEach((listener) => listener()); } });
export function useLearningState(): LearningStateData { return useSyncExternalStore(learningStateStore.subscribe, learningStateStore.getSnapshot, learningStateStore.getSnapshot); }
