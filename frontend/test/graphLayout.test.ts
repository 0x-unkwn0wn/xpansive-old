import { describe, expect, it } from "vitest";
import { getGraphLayoutProfile, graphLayoutOptions, isStructuralForLayout, relationLayoutInfluence } from "../src/graphLayout.js";

describe("graph layout configuration", () => {
  it("increases global separation and effort as the real graph grows", () => {
    const small = getGraphLayoutProfile(30, 35, "global");
    const large = getGraphLayoutProfile(600, 1_800, "global");
    expect(large.nodeRepulsion).toBeGreaterThan(small.nodeRepulsion);
    expect(large.idealEdgeLength).toBeGreaterThan(small.idealEdgeLength);
    expect(large.iterations).toBeGreaterThan(small.iterations);
    expect(large.gravity).toBeLessThan(small.gravity);
  });

  it("keeps the established filtered tuning distinct from the catalog", () => {
    const filtered = getGraphLayoutProfile(80, 100, "filtered", 45);
    const global = getGraphLayoutProfile(80, 100, "global", 45);
    expect(filtered.scope).toBe("filtered");
    expect(global.nodeRepulsion).toBeGreaterThan(filtered.nodeRepulsion);
    expect(global.gravity).toBeLessThan(filtered.gravity);

    const filteredOptions = graphLayoutOptions(filtered) as unknown as Record<string, unknown>;
    const globalOptions = graphLayoutOptions(global) as unknown as Record<string, unknown>;
    expect(filteredOptions["idealEdgeLength"]).toBe(filtered.idealEdgeLength);
    expect(filteredOptions["edgeElasticity"]).toBe(0.35);
    expect(globalOptions["name"]).toBe("klay");
    expect(globalOptions["klay"]).toMatchObject({
      crossingMinimization: "LAYER_SWEEP",
      direction: "DOWN",
    });
  });

  it("separates semantic importance from spatial influence", () => {
    expect(relationLayoutInfluence("requires").layoutWeight)
      .toBeGreaterThan(relationLayoutInfluence("uses").layoutWeight);
    expect(relationLayoutInfluence("compares_with").layoutWeight)
      .toBeLessThan(relationLayoutInfluence("compares_with").semanticWeight);
    expect(relationLayoutInfluence("unknown_future_type")).toEqual({
      semanticWeight: 0.5,
      layoutWeight: 0.45,
    });
    expect(isStructuralForLayout("requires")).toBe(true);
    expect(isStructuralForLayout("part_of")).toBe(true);
    expect(isStructuralForLayout("uses")).toBe(false);
    expect(isStructuralForLayout("compares_with")).toBe(false);
  });
});
