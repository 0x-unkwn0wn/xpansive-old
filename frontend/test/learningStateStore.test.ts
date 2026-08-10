import { beforeEach, describe, expect, it } from "vitest";
import { learningStateStore } from "../src/learningStateStore.js";
const A = "11111111-1111-4111-8111-111111111111";

describe("local learning state", () => {
  beforeEach(() => { localStorage.clear(); learningStateStore.resetForTests(); });
  it("starts empty and persists atomic states", () => { expect(learningStateStore.getConceptState(A)).toBe("unknown"); learningStateStore.setConceptState(A, "learning"); expect(learningStateStore.getConceptState(A)).toBe("learning"); learningStateStore.setConceptState(A, "understood"); expect(JSON.parse(localStorage.getItem("xpansive.learning-state")!).concepts[A]).toBe("understood"); learningStateStore.clearConceptState(A); expect(learningStateStore.getConceptState(A)).toBe("unknown"); });
  it("recovers from corrupt and unknown schemas", () => { localStorage.setItem("xpansive.learning-state", "{"); learningStateStore.resetForTests(); expect(learningStateStore.getAllStates()).toEqual({}); localStorage.setItem("xpansive.learning-state", JSON.stringify({ schema: "future", version: 9, concepts: { [A]: "understood" } })); learningStateStore.resetForTests(); expect(learningStateStore.getAllStates()).toEqual({}); });
  it("filters invalid ids and tracks editorial routes", () => { localStorage.setItem("xpansive.learning-state", JSON.stringify({ schema: "xpansive-learning-state", version: 2, concepts: { bad: "understood", [A]: "wrong" }, trackedRouteIds: ["bad", A] })); learningStateStore.resetForTests(); expect(learningStateStore.getAllStates()).toEqual({}); expect(learningStateStore.isRouteTracked(A)).toBe(true); learningStateStore.untrackRoute(A); expect(learningStateStore.isRouteTracked(A)).toBe(false); });
  it("migrates v1 concept states without inventing routes from old concept goals", () => { localStorage.setItem("xpansive.learning-state", JSON.stringify({ schema: "xpansive-learning-state", version: 1, concepts: { [A]: "understood" }, goals: [A] })); learningStateStore.resetForTests(); expect(learningStateStore.getConceptState(A)).toBe("understood"); expect(learningStateStore.getSnapshot().trackedRouteIds).toEqual([]); });
});
