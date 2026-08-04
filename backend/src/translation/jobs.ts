import type { Transaction } from "kysely";
import type { Database } from "../db/schema.js";

export function enqueueTranslation(
  trx: Transaction<Database>,
  targetType: "concept" | "learning_path",
  targetVersionId: string,
  targetLocale = "en",
): Promise<unknown> {
  return trx.insertInto("translation_job").values({
    target_type: targetType, target_version_id: targetVersionId,
    source_locale: "es", target_locale: targetLocale, last_error: null,
  }).onConflict((oc) => oc.columns(["target_type", "target_version_id", "target_locale"]).doNothing())
    .execute();
}
