import { describe, expect, it } from "vitest";
import { modernDomains } from "../src/domain/seed/modernDomains.js";

describe("catálogo panorámico de informática moderna", () => {
  it("mantiene áreas, conceptos y rutas identificables sin duplicados", () => {
    expect(modernDomains.length).toBeGreaterThanOrEqual(4);
    const domainCodes = modernDomains.map((domain) => domain.domainCode);
    const conceptSlugs = modernDomains.flatMap((domain) => domain.concepts.map((concept) => concept.slug));
    const routeSlugs = modernDomains.flatMap((domain) => domain.learningPaths.map((route) => route.slug));

    expect(new Set(domainCodes).size).toBe(domainCodes.length);
    expect(new Set(conceptSlugs).size).toBe(conceptSlugs.length);
    expect(new Set(routeSlugs).size).toBe(routeSlugs.length);
    for (const domain of modernDomains) {
      expect(domain.domainDescription.length).toBeGreaterThan(20);
      expect(domain.concepts.length).toBeGreaterThanOrEqual(8);
      expect(domain.learningPaths.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("solo enlaza conceptos definidos en la ampliación o en el catálogo previo", () => {
    const local = new Set(modernDomains.flatMap((domain) => domain.concepts.map((concept) => concept.slug)));
    const previousCatalog = new Set([
      "api", "http", "sql", "deployment-pipeline", "tcp", "distributed-trace",
      "observability", "web-accessibility", "tls", "c",
    ]);
    const known = (slug: string) => local.has(slug) || previousCatalog.has(slug);

    for (const domain of modernDomains) {
      for (const relation of domain.relations) {
        expect(known(relation.source), `origen desconocido: ${relation.source}`).toBe(true);
        expect(known(relation.target), `destino desconocido: ${relation.target}`).toBe(true);
      }
      for (const concept of domain.learningPaths.flatMap((path) => path.blocks.flatMap((block) => block.concepts))) {
        expect(known(concept.slug), `concepto de ruta desconocido: ${concept.slug}`).toBe(true);
      }
    }
  });
});
