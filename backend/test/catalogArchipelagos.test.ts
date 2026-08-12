import { describe, expect, it } from "vitest";
import * as software from "../src/domain/seed/softwareDomain.js";
import * as cloud from "../src/domain/seed/cloudDomain.js";
import { expansionDomains } from "../src/domain/seed/expansionDomains.js";
import { modernDomains } from "../src/domain/seed/modernDomains.js";

const areas = [
  { concepts: software.concepts, relations: software.relations, learningPaths: software.learningPaths },
  { concepts: cloud.concepts, relations: cloud.relations, learningPaths: cloud.learningPaths },
  ...expansionDomains,
  ...modernDomains,
];
const relations = areas.flatMap((area) => area.relations);

function degree(slug: string): number {
  return relations.filter((relation) => relation.source === slug || relation.target === slug).length;
}

describe("núcleos fundamentales del catálogo", () => {
  it.each([
    ["software-architecture", 5],
    ["functional-programming", 5],
    ["computational-complexity", 5],
    ["cloud-computing", 6],
    ["computer-graphics", 5],
  ])("%s deja de ser un archipiélago de una sola relación", (slug, minimumDegree) => {
    expect(degree(slug)).toBeGreaterThanOrEqual(minimumDegree);
  });

  it("cada ampliación contiene puentes hacia el catálogo existente", () => {
    expect(relations).toContainEqual({ source: "software-dependency", type: "uses", target: "coupling" });
    expect(relations).toContainEqual({ source: "functional-programming", type: "uses", target: "runtime-system" });
    expect(relations).toContainEqual({ source: "breadth-first-search", type: "uses", target: "time-complexity" });
    expect(relations).toContainEqual({ source: "autoscaling", type: "implements", target: "cloud-elasticity" });
    expect(relations).toContainEqual({ source: "game-loop", type: "uses", target: "computer-graphics" });
  });

  it("publica una ruta de área que hace descubrible cada núcleo ampliado", () => {
    const routeSlugs = new Set(areas.flatMap((area) => area.learningPaths.map((path) => path.slug)));
    expect([...routeSlugs]).toEqual(expect.arrayContaining([
      "decisiones-y-modulos-de-software",
      "principios-del-modelo-cloud",
      "razonar-sobre-el-coste-de-un-algoritmo",
      "funciones-valores-y-efectos",
      "de-la-escena-al-pixel",
    ]));
  });
});
