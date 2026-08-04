/**
 * El seed puebla una base vacia y nunca destruye nada.
 *
 * Antes existia `npm run seed -- --reset`, que hacia TRUNCATE del modelo entero
 * para volver a sembrar encima. Se retiro: con mas de un dominio y contenido
 * creado por personas, ese comando era una perdida de datos esperando a que
 * alguien lo escribiera por costumbre.
 *
 * Lo que fija este test es justo eso: **la segunda pasada no toca la base**, y
 * no lo hace fallando, sino no haciendo nada — porque el sitio natural del seed
 * es el arranque de un despliegue, y ahi la segunda vez no puede tumbar nada.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import { resetContent } from "../src/db/resetContent.js";
import * as cs from "../src/domain/seed/csDomain.js";
import { seed } from "../src/domain/seed/seed.js";
import { createDomain } from "../src/engine/domains.js";
import { resetDatabase } from "./helpers/fixtures.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await closeDb();
});

async function conceptCount(): Promise<number> {
  const row = await db
    .selectFrom("concept")
    .select((eb) => eb.fn.countAll<number>().as("total"))
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

describe("el seed siembra una vez", () => {
  it("puebla una base vacia", async () => {
    const result = await seed();

    expect(result.alreadySeeded).toBe(false);
    expect(result.concepts).toBe(cs.concepts.length);
    expect(await conceptCount()).toBe(cs.concepts.length);
  });

  it("la segunda pasada no escribe nada y sale bien", async () => {
    const first = await seed();
    const second = await seed();

    expect(second.alreadySeeded).toBe(true);
    expect(second.domainId).toBe(first.domainId);
    expect(second.concepts).toBe(0);

    // Y el contenido de la primera sigue intacto: no se reescribio encima.
    expect(await conceptCount()).toBe(cs.concepts.length);
  });

  it("NO borra los dominios que se crearon despues", async () => {
    // Este es el caso que motivo el cambio: sembrar "cs", crear "sec" a mano, y
    // que una segunda pasada del seed no se lleve "sec" por delante.
    await seed();
    const sec = await createDomain(db, { code: "sec", name: "Ciberseguridad" });

    await seed();

    const survivor = await db
      .selectFrom("domain")
      .select(["id", "code"])
      .where("id", "=", sec.id)
      .executeTakeFirst();

    expect(survivor).toMatchObject({ code: "sec" });
  });

  it("no deja rastro de la opcion --reset", async () => {
    // El seed ya no acepta opciones. Si alguien reintroduce un parametro que
    // vacie el modelo, este test es el sitio donde tiene que discutirse.
    expect(seed.length).toBe(0);
  });

  it("el reset de contenido conserva usuarios y contrasenas", async () => {
    await seed();
    const before = await db
      .selectFrom("app_user")
      .select(["id", "password_hash", "password_updated_at"])
      .where("username", "=", cs.seedAuthorUsername)
      .executeTakeFirstOrThrow();

    await resetContent();
    await seed();

    const after = await db
      .selectFrom("app_user")
      .select(["id", "password_hash", "password_updated_at"])
      .where("username", "=", cs.seedAuthorUsername)
      .executeTakeFirstOrThrow();

    expect(after).toEqual(before);
    expect(await conceptCount()).toBe(cs.concepts.length);
  });
});
