/**
 * Crea la base de datos de test si no existe y le aplica las migraciones.
 * Corre una vez por ejecucion de vitest, antes de cualquier fichero de test.
 */
import pg from "pg";

const TEST_URL = process.env.DATABASE_URL;

export default async function globalSetup(): Promise<void> {
  if (TEST_URL === undefined) {
    throw new Error("DATABASE_URL no esta definida (deberia venir de vitest.config.ts).");
  }

  const url = new URL(TEST_URL);
  const testDbName = url.pathname.replace(/^\//, "");

  // Se conecta a la base "postgres" para poder crear la de test: CREATE DATABASE
  // no puede ejecutarse desde dentro de la base que se esta creando.
  const adminUrl = new URL(TEST_URL);
  adminUrl.pathname = "/postgres";

  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `No se pudo conectar a Postgres en ${url.host}. Los tests necesitan la base ` +
        `levantada: ejecuta "npm run db:up" desde la raiz del repo.\n` +
        `Causa: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [
      testDbName,
    ]);
    if (existing.rowCount === 0) {
      // El nombre viene de nuestra propia configuracion, no de entrada de usuario,
      // pero CREATE DATABASE no admite parametros: se cita como identificador.
      await admin.query(`CREATE DATABASE "${testDbName.replace(/"/g, '""')}"`);
    }
  } finally {
    await admin.end();
  }

  // La migracion se importa despues de asegurar que la base existe, porque el
  // cliente abre el pool contra DATABASE_URL al importarse.
  const { migrate } = await import("../../src/db/migrate.js");
  const { closeDb } = await import("../../src/db/client.js");
  try {
    await migrate();
  } finally {
    await closeDb();
  }
}
