import { defineConfig } from "vitest/config";

/**
 * Base aparte de la de desarrollo: los tests truncan tablas entre casos y no
 * deben tocar los datos sembrados con los que se prueba a mano.
 *
 * Se asigna aqui, en el ambito del modulo de configuracion, y no solo en
 * `test.env`: globalSetup corre en el proceso principal antes de que vitest
 * inyecte `test.env` en los workers, asi que sin esto no la veria.
 *
 * Se sobreescribe sin condiciones a proposito: que una variable del entorno
 * pudiera apuntar los tests a la base de desarrollo seria una forma tonta de
 * perder datos.
 */
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://phoenix:phoenix@127.0.0.1:5433/phoenix_knowledge_test";

export default defineConfig({
  test: {
    globalSetup: ["./test/helpers/globalSetup.ts"],
    env: { DATABASE_URL: process.env.DATABASE_URL },
    // Un solo fichero a la vez: todos comparten la misma base de test y se
    // pisarian al truncar.
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
