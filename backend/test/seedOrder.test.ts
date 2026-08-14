import { describe, expect, it } from "vitest";
import * as cs from "../src/domain/seed/csDomain.js";
import * as security from "../src/domain/seed/secDomain.js";
import * as database from "../src/domain/seed/dbDomain.js";
import * as devops from "../src/domain/seed/devopsDomain.js";
import * as software from "../src/domain/seed/softwareDomain.js";
import * as cloud from "../src/domain/seed/cloudDomain.js";
import { modernDomains } from "../src/domain/seed/modernDomains.js";
import { expansionSeedOrder } from "../src/domain/seed/seedExpansionDomains.js";
import * as ai from "../src/domain/seed/aiDomain.js";
import type { SeedConcept, SeedLearningPath, SeedRelation } from "../src/domain/seed/csDomain.js";

interface SeedStage {
  domainCode: string;
  concepts: SeedConcept[];
  relations: SeedRelation[];
  learningPaths: SeedLearningPath[];
}

const stages: SeedStage[] = [
  { domainCode: "cs", concepts: cs.concepts, relations: cs.relations, learningPaths: cs.learningPaths },
  { domainCode: "sec", concepts: [], relations: [], learningPaths: security.learningPaths },
  { domainCode: "db", concepts: database.concepts, relations: database.relations, learningPaths: database.learningPaths },
  { domainCode: "devops", concepts: devops.concepts, relations: devops.relations, learningPaths: devops.learningPaths },
  { domainCode: "software", concepts: software.concepts, relations: software.relations, learningPaths: software.learningPaths },
  { domainCode: "cloud", concepts: cloud.concepts, relations: cloud.relations, learningPaths: cloud.learningPaths },
  ...modernDomains,
  ...expansionSeedOrder,
  { domainCode: ai.domainCode, concepts: ai.concepts, relations: ai.relations, learningPaths: ai.learningPaths },
];

describe("orden del seed completo", () => {
  it("cada etapa solo referencia conceptos creados por ella o por una etapa anterior", () => {
    const available = new Set<string>();
    for (const stage of stages) {
      stage.concepts.forEach((concept) => available.add(concept.slug));
      const references = [
        ...stage.relations.flatMap((relation) => [relation.source, relation.target]),
        ...stage.learningPaths.flatMap((path) => path.blocks.flatMap((block) =>
          block.concepts.map((concept) => concept.slug))),
      ];
      for (const slug of references) {
        expect(available.has(slug), `${stage.domainCode} referencia antes de tiempo: ${slug}`).toBe(true);
      }
    }
  });
});
