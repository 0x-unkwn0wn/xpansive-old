import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../src/db/client.js";
import { listRelationTypes } from "../src/engine/relations.js";
import { multidisciplinaryFixtures } from "../src/domain/seed/multidisciplinaryFixtures.js";
import { setupFixtures, type Fixtures } from "./helpers/fixtures.js";

describe("ontologías aisladas por espacio", () => {
  let fx: Fixtures;
  beforeEach(async () => { fx = await setupFixtures(); });

  it("permite el mismo código con semántica distinta y lo descubre por espacio", async () => {
    const space = await db.insertInto("knowledge_space").values({ code: "history", name: "Historia" })
      .returning("id").executeTakeFirstOrThrow();
    await db.insertInto("relation_type").values({
      knowledge_space_id: space.id, code: "depends_on", label: "Depende históricamente de",
      semantic_group: "causal",
    }).execute();

    const cs = await listRelationTypes(db, "computer-science");
    const history = await listRelationTypes(db, "history");
    expect(cs.find((type) => type.code === "depends_on")?.label).toBe("Depende de");
    expect(history).toEqual([expect.objectContaining({ code: "depends_on", group: "causal", knowledgeSpace: "history" })]);
  });

  it("rechaza una relación cuyo tipo pertenece a otro espacio", async () => {
    const history = await db.insertInto("knowledge_space").values({ code: "history", name: "Historia" })
      .returning("id").executeTakeFirstOrThrow();
    const type = await db.insertInto("relation_type").values({ knowledge_space_id: history.id, code: "precedes", label: "Precede a" })
      .returning("id").executeTakeFirstOrThrow();
    const concepts = await db.insertInto("concept").values([
      { slug: "evento-a" }, { slug: "evento-b" },
    ]).returning("id").execute();
    const relation = await db.insertInto("relation").defaultValues().returning("id").executeTakeFirstOrThrow();
    await expect(db.insertInto("relation_version").values({
      relation_id: relation.id, version_num: 1, source_concept_id: concepts[0]!.id,
      target_concept_id: concepts[1]!.id, relation_type_id: type.id,
      status: "published", created_by: fx.users.author.id,
    }).execute()).rejects.toThrow(/no pertenece al espacio/i);
  });
});

describe("stress fixtures multidisciplinares", () => {
  it("cubren cuatro disciplinas sin vocabulario compartido obligatorio", () => {
    expect(multidisciplinaryFixtures).toHaveLength(4);
    for (const fixture of multidisciplinaryFixtures) {
      expect(fixture.concepts.length).toBeGreaterThanOrEqual(10);
      expect(fixture.concepts.length).toBeLessThanOrEqual(20);
      expect(fixture.relationTypes.length).toBeGreaterThanOrEqual(5);
      expect(fixture.areas.length).toBeGreaterThanOrEqual(3);
    }
  });
});
