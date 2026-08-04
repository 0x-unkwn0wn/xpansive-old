import { describe, expect, it } from "vitest";
import { expansionDomains } from "../src/domain/seed/expansionDomains.js";

describe("ampliación curricular", () => {
  it("aporta profundidad sin duplicar identidades", () => {
    const concepts = expansionDomains.flatMap((domain) => domain.concepts);
    const routes = expansionDomains.flatMap((domain) => domain.learningPaths);
    expect(expansionDomains).toHaveLength(7);
    expect(concepts.length).toBeGreaterThanOrEqual(60);
    expect(routes.length).toBeGreaterThanOrEqual(15);
    expect(new Set(concepts.map((concept) => concept.slug)).size).toBe(concepts.length);
    expect(new Set(routes.map((route) => route.slug)).size).toBe(routes.length);
  });

  it("mantiene contenido sustancial y rutas publicadas", () => {
    for (const domain of expansionDomains) {
      expect(domain.sources.length).toBeGreaterThan(0);
      expect(domain.learningPaths.length).toBeGreaterThanOrEqual(2);
      for (const concept of domain.concepts) {
        expect(concept.summary.length).toBeGreaterThan(40);
        expect(concept.body.length).toBeGreaterThan(100);
        expect(concept.sources?.length).toBeGreaterThan(0);
      }
      for (const route of domain.learningPaths) {
        expect(route.status).toBe("published");
        expect(route.blocks.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
