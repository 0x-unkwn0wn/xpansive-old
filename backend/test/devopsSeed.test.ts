import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import * as devops from "../src/domain/seed/devopsDomain.js";
import { seed } from "../src/domain/seed/seed.js";
import { seedDevops } from "../src/domain/seed/seedDevops.js";
import { resetDatabase } from "./helpers/fixtures.js";

beforeEach(async () => {
  await resetDatabase();
  await seed();
});

afterAll(async () => closeDb());

describe("seed del área DevOps", () => {
  it("crea el área, reutiliza conceptos globales y no duplica al repetirse", async () => {
    expect(await seedDevops()).toMatchObject({
      domainCreated: true,
      conceptsCreated: devops.concepts.length,
      relationsCreated: devops.relations.length,
      routesCreated: devops.learningPaths.length,
    });
    expect(await seedDevops()).toMatchObject({
      domainCreated: false, conceptsCreated: 0, relationsCreated: 0, routesCreated: 0,
    });

    const usedContainer = await db.selectFrom("learning_path_block_concept")
      .innerJoin("concept", "concept.id", "learning_path_block_concept.concept_id")
      .select("concept.slug").where("concept.slug", "=", "container").executeTakeFirst();
    expect(usedContainer?.slug).toBe("container");
  });
});
