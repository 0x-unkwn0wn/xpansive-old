/**
 * Ejecuta db/checks/schema_guarantees.sql y reenvia sus NOTICE a la consola.
 *
 * Va por el cliente de pg en crudo, no por Kysely, por dos razones: hay que
 * escuchar el evento "notice" para ver el resultado de cada comprobacion, y el
 * fichero es SQL multi-sentencia con bloques DO.
 *
 * Uso: npm run db:check
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import { config, repoRoot } from "../config.js";
import { isEntrypoint } from "../lib/entrypoint.js";

const CHECK_FILE = resolve(repoRoot, "db", "checks", "schema_guarantees.sql");

export async function runSchemaChecks(): Promise<void> {
  const sql = await readFile(CHECK_FILE, "utf8");
  const client = new pg.Client({ connectionString: config.databaseUrl });

  client.on("notice", (notice) => {
    const message = notice.message ?? "";
    if (message.trim() === "") {
      console.log("");
      return;
    }
    console.log(`  ${message}`);
  });

  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

if (isEntrypoint(import.meta.url)) {
  try {
    await runSchemaChecks();
  } catch (error) {
    console.error(
      "\nLas garantias del esquema no se cumplen:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  }
}
