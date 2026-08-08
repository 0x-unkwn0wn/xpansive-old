import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";

export async function glossaryTranslation(db: Kysely<Database>, text: string, source: string, target: string): Promise<string | undefined> {
  const row = await db.selectFrom("translation_glossary").select("target_text").where("source_locale", "=", source)
    .where("target_locale", "=", target).where("source_text", "=", text.trim().toLocaleLowerCase(source)).executeTakeFirst();
  return row?.target_text;
}

export async function glossaryTerms(
  db: Kysely<Database>, text: string, source: string, target: string,
): Promise<Array<{ source: string; target: string }>> {
  const lowered = text.toLocaleLowerCase(source);
  const rows = await db.selectFrom("translation_glossary").select(["source_text", "target_text"])
    .where("source_locale", "=", source).where("target_locale", "=", target).execute();
  return rows
    .filter((row) => row.source_text.length >= 3 && lowered.includes(row.source_text.toLocaleLowerCase(source)))
    .sort((a, b) => b.source_text.length - a.source_text.length)
    .map((row) => ({ source: row.source_text, target: row.target_text }));
}
