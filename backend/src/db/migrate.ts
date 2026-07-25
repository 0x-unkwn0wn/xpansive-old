/**
 * Runner de migraciones minimo y explicito.
 *
 * Reglas:
 *  - Cada fichero .sql de db/migrations/ se aplica una sola vez, en orden
 *    alfabetico (de ahi el prefijo numerico 0001_, 0002_...).
 *  - Cada migracion corre dentro de su propia transaccion: si falla, no deja
 *    el esquema a medias.
 *  - Se guarda el checksum del fichero. Si una migracion ya aplicada cambia de
 *    contenido, el runner falla en lugar de ignorarlo en silencio.
 *
 * Uso: npm run migrate  (desde la raiz o desde backend/)
 */
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { config } from "../config.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { closeDb, db } from "./client.js";
import { sql } from "kysely";

async function ensureMigrationTable(): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS schema_migration (
      filename    TEXT PRIMARY KEY,
      checksum    TEXT NOT NULL,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);
}

function checksumOf(contents: string): string {
  // Normalizamos CRLF para que el checksum no dependa del checkout en Windows.
  return createHash("sha256")
    .update(contents.replace(/\r\n/g, "\n"))
    .digest("hex");
}

export async function migrate(): Promise<string[]> {
  await ensureMigrationTable();

  const files = (await readdir(config.migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const applied = new Map(
    (
      await db.selectFrom("schema_migration").selectAll().execute()
    ).map((row) => [row.filename, row.checksum]),
  );

  const justApplied: string[] = [];

  for (const filename of files) {
    const contents = await readFile(resolve(config.migrationsDir, filename), "utf8");
    const checksum = checksumOf(contents);
    const previous = applied.get(filename);

    if (previous !== undefined) {
      if (previous !== checksum) {
        throw new Error(
          `La migracion ${filename} ya esta aplicada pero su contenido ha cambiado.\n` +
            `Crea una migracion nueva en vez de editar una ya aplicada ` +
            `(o resetea la base con: npm run db:reset).`,
        );
      }
      continue;
    }

    await db.transaction().execute(async (trx) => {
      await sql.raw(contents).execute(trx);
      await trx
        .insertInto("schema_migration")
        .values({ filename, checksum })
        .execute();
    });

    justApplied.push(filename);
    console.log(`  aplicada  ${filename}`);
  }

  return justApplied;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const results = await migrate();
    console.log(
      results.length === 0
        ? "Sin migraciones pendientes."
        : `${results.length} migracion(es) aplicada(s).`,
    );
  } catch (error) {
    console.error("Fallo la migracion:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
