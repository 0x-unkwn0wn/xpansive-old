import { describe, expect, it } from "vitest";
import { buildAdaptivePath } from "../src/graph/adaptivePath.js";
import { buildTestSnapshot } from "./helpers/graphFixture.js";

describe("adaptive learning path", () => {
  it("orders transitive prerequisites and excludes understood concepts", () => {
    const graph = buildTestSnapshot({ concepts: ["linux", "containers", "kubernetes"], edges: ["containers requires linux", "kubernetes requires containers"] });
    const result = buildAdaptivePath(graph, "kubernetes", new Set(["linux"]), new Set(["containers"]));
    expect(result.steps.map((step) => step.concept.id)).toEqual(["containers", "kubernetes"]);
    expect(result.steps[0]?.localState).toBe("learning");
  });
  it("terminates cycles deterministically", () => {
    const graph = buildTestSnapshot({ concepts: ["a", "b", "c"], edges: ["a requires b", "b requires c", "c requires a"] });
    const first = buildAdaptivePath(graph, "a", new Set(), new Set());
    const second = buildAdaptivePath(graph, "a", new Set(), new Set());
    expect(first.steps.map((step) => step.concept.id)).toEqual(second.steps.map((step) => step.concept.id));
    expect(first.cycles).toHaveLength(1);
  });
  it("reports truncation at the depth boundary", () => {
    const graph = buildTestSnapshot({ concepts: ["a", "b", "c"], edges: ["a requires b", "b requires c"] });
    expect(buildAdaptivePath(graph, "a", new Set(), new Set(), { maxDepth: 1 }).truncated).toBe(true);
  });
});
