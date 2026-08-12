import { describe, expect, it } from "vitest";
import { expansionDomains } from "../src/domain/seed/expansionDomains.js";
import { expansionSeedOrder } from "../src/domain/seed/seedExpansionDomains.js";
import * as cs from "../src/domain/seed/csDomain.js";
import * as database from "../src/domain/seed/dbDomain.js";
import * as devops from "../src/domain/seed/devopsDomain.js";
import * as software from "../src/domain/seed/softwareDomain.js";
import * as cloud from "../src/domain/seed/cloudDomain.js";
import { modernDomains } from "../src/domain/seed/modernDomains.js";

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

  it("resuelve rutas transversales también al sembrar una base vacía", () => {
    const available = new Set([
      ...cs.concepts, ...database.concepts, ...devops.concepts, ...software.concepts,
      ...cloud.concepts, ...modernDomains.flatMap((domain) => domain.concepts),
    ].map((concept) => concept.slug));

    for (const domain of expansionSeedOrder) {
      domain.concepts.forEach((concept) => available.add(concept.slug));
      const references = [
        ...domain.relations.flatMap((relation) => [relation.source, relation.target]),
        ...domain.learningPaths.flatMap((path) => path.blocks.flatMap((block) =>
          block.concepts.map((concept) => concept.slug))),
      ];
      for (const slug of references) {
        expect(available.has(slug), `${domain.domainCode} referencia antes de tiempo: ${slug}`).toBe(true);
      }
    }
  });

  it("integra la orientación a objetos en el grafo en vez de dejarla aislada", () => {
    const programming = expansionDomains.find((domain) => domain.domainCode === "programming-languages")!;
    const fundamental = new Set(["object", "class", "encapsulation", "object-composition", "polymorphism", "interface"]);
    expect(programming.concepts.filter((concept) => fundamental.has(concept.slug))).toHaveLength(fundamental.size);

    const oopRelations = programming.relations.filter((relation) =>
      relation.source === "object-oriented-programming" || relation.target === "object-oriented-programming");
    expect(oopRelations.length).toBeGreaterThanOrEqual(7);
    expect(oopRelations).toContainEqual({
      source: "object-oriented-programming", type: "compares_with", target: "functional-programming",
    });
    expect(programming.relations).toContainEqual({ source: "software-module", type: "uses", target: "encapsulation" });
  });
});
