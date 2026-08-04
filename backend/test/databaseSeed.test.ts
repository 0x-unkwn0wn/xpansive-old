import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import * as database from "../src/domain/seed/dbDomain.js";
import { seed } from "../src/domain/seed/seed.js";
import { seedDatabase } from "../src/domain/seed/seedDatabase.js";
import { resetDatabase } from "./helpers/fixtures.js";

beforeEach(async () => {
  await resetDatabase();
  await seed();
});

afterAll(async () => {
  await closeDb();
});

describe("seed del área de bases de datos", () => {
  it("crea conceptos globales y dos rutas publicadas", async () => {
    const result = await seedDatabase();
    expect(result).toMatchObject({
      domainCreated: true,
      conceptsCreated: database.concepts.length,
      relationsCreated: database.relations.length,
      routesCreated: database.learningPaths.length,
    });

    const domain = await db.selectFrom("domain").select(["name", "description"])
      .where("code", "=", database.domainCode).executeTakeFirstOrThrow();
    expect(domain).toEqual({ name: database.domainName, description: database.domainDescription });

    const routes = await db.selectFrom("learning_path").innerJoin(
      "domain", "domain.id", "learning_path.domain_id",
    ).select("learning_path.slug").where("domain.code", "=", database.domainCode).execute();
    expect(routes.map((route) => route.slug).sort()).toEqual(
      database.learningPaths.map((route) => route.slug).sort(),
    );
  });

  it("es aditivo e idempotente", async () => {
    await seedDatabase();
    expect(await seedDatabase()).toMatchObject({
      domainCreated: false, conceptsCreated: 0, relationsCreated: 0, routesCreated: 0,
    });
  });
});
