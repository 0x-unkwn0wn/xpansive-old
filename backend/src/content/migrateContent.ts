/** Externaliza cuerpos legacy de PostgreSQL como objetos Markdown verificables. */
import { closeDb, db } from "../db/client.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { putMarkdown } from "./contentStore.js";

export async function migrateContent(): Promise<number> {
  const versions = await db.selectFrom("concept_version")
    .select(["id", "body"])
    .where("body", "is not", null)
    .where("content_hash", "is", null)
    .execute();
  let migrated = 0;
  for (const version of versions) {
    if (version.body === null) continue;
    const hash = await putMarkdown(db, version.body);
    await db.updateTable("concept_version")
      .set({ content_hash: hash, body: null })
      .where("id", "=", version.id)
      .where("content_hash", "is", null)
      .execute();
    migrated += 1;
  }
  return migrated;
}

if (isEntrypoint(import.meta.url)) {
  try {
    console.log(`${await migrateContent()} cuerpo(s) externalizado(s).`);
  } finally {
    await closeDb();
  }
}
