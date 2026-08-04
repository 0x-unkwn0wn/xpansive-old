import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";

export async function glossaryTranslation(db: Kysely<Database>, text: string, source: string, target: string): Promise<string | undefined> {
  const row = await db.selectFrom("translation_glossary").select("target_text").where("source_locale", "=", source)
    .where("target_locale", "=", target).where("source_text", "=", text.trim().toLocaleLowerCase(source)).executeTakeFirst();
  return row?.target_text;
}
