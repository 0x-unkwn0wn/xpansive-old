/**
 * Reinicia los datos de la aplicacion sin destruir las cuentas.
 *
 * A diferencia de borrar el volumen de Postgres, conservar `app_user` mantiene
 * ids, perfiles, roles y, sobre todo, los hashes de contrasena elegidos por las
 * personas. Las sesiones si se eliminan: despues de un reset hay que volver a
 * entrar.
 */
import { sql } from "kysely";
import { isEntrypoint } from "../lib/entrypoint.js";
import { closeDb, db } from "./client.js";

// Glosario y memoria son configuración editorial, no contenido publicado. Si se
// vacían conservando schema_migration, las migraciones que los sembraron no se
// vuelven a ejecutar y el traductor pierde silenciosamente su terminología.
const PRESERVED_TABLES = new Set([
  "app_user",
  "schema_migration",
  "translation_glossary",
  "translation_memory",
]);

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

export async function resetContent(): Promise<string[]> {
  const result = await sql<{ tablename: string }>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `.execute(db);

  const tables = result.rows
    .map((row) => row.tablename)
    .filter((table) => !PRESERVED_TABLES.has(table));

  if (tables.length === 0) return [];

  await sql
    .raw(
      `TRUNCATE TABLE ${tables.map(quoteIdentifier).join(", ")} ` +
        "RESTART IDENTITY CASCADE",
    )
    .execute(db);

  return tables;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const tables = await resetContent();
    console.log(
      `Contenido reiniciado (${tables.length} tablas). ` +
        "Usuarios y contrasenas conservados; sesiones cerradas.",
    );
  } catch (error) {
    console.error(
      "Fallo el reinicio:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
