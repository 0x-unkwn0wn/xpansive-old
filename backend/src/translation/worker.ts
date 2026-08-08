import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { sql } from "kysely";
import { config } from "../config.js";
import { closeDb, db } from "../db/client.js";
import { resolveBody } from "../content/contentStore.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { errorFields, log } from "../lib/logger.js";
import { glossaryTerms, glossaryTranslation } from "./glossary.js";
import { translateWithContext, type TranslationField, type TranslationProvider } from "./translator.js";

type Job = { id: string; target_type: "concept" | "learning_path"; target_version_id: string; source_locale: string; target_locale: string; attempts: number };

const protectedPattern = /```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s)]+|\[\[[a-z0-9-]+\]\]/gi;

function escapeRegex(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"); }

function protect(text: string, terms: Array<{ source: string; target: string }> = []): { text: string; values: string[] } {
  const values: string[] = [];
  let protectedText = text.replace(protectedPattern, (value) => { const token = `__PHOENIX_${values.length}__`; values.push(value); return token; });
  for (const term of terms) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(term.source)}(?![\\p{L}\\p{N}])`, "giu");
    protectedText = protectedText.replace(pattern, () => {
      const token = `__PHOENIX_${values.length}__`; values.push(term.target); return token;
    });
  }
  return { text: protectedText, values };
}

function restore(text: string, values: string[]): string {
  let result = text;
  values.forEach((value, index) => { result = result.replaceAll(`__PHOENIX_${index}__`, value); });
  if (result.includes("__PHOENIX_")) throw new Error("El traductor no conservo todos los marcadores protegidos.");
  return result;
}

const libreTranslateProvider: TranslationProvider = {
  async translate(text, sourceLanguage, targetLanguage) {
    const response = await fetch(new URL("/translate", config.translationUrl), {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ q: text, source: sourceLanguage, target: targetLanguage, format: "text" }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`El traductor local respondio ${response.status}.`);
    let payload: { translatedText?: string };
    try {
      payload = await response.json() as { translatedText?: string };
    } catch (cause) {
      throw new Error("El traductor local devolvio JSON malformado.", { cause });
    }
    if (typeof payload.translatedText !== "string") throw new Error("El traductor local devolvio una respuesta malformada.");
    return payload.translatedText;
  },
};

async function translate(text: string | null, source: string, target: string, metadata: {
  entityType?: string; field?: TranslationField; context?: string; style?: string;
} = {}): Promise<string | null> {
  if (text === null || text.trim() === "") return text;
  const glossary = await glossaryTranslation(db, text, source, target);
  if (glossary !== undefined) return glossary;
  const safe = protect(text, await glossaryTerms(db, text, source, target));
  const translated = await translateWithContext({
    text: safe.text, sourceLanguage: source, targetLanguage: target, ...metadata,
  }, libreTranslateProvider);
  return restore(translated, safe.values);
}

function hash(value: unknown): string { return createHash("sha256").update(JSON.stringify(value)).digest("hex"); }

async function translateConcept(job: Job): Promise<void> {
  const row = await db.selectFrom("concept_version").selectAll().where("id", "=", job.target_version_id).executeTakeFirstOrThrow();
  const body = await resolveBody(db, row.body, row.content_hash);
  const source = { name: row.name, aliases: row.aliases, summary: row.summary, body };
  const translated = {
    name: (await translate(row.name, job.source_locale, job.target_locale, { entityType: "concept", field: "entity_name", context: "Nombre de un concepto tecnico", style: "natural, concise, technical" }))!,
    aliases: await Promise.all(row.aliases.map(async (item) => (await translate(item, job.source_locale, job.target_locale, { entityType: "concept", field: "entity_name" }))!)),
    summary: await translate(row.summary, job.source_locale, job.target_locale, { entityType: "concept", field: "short_description" }),
    body: await translate(body, job.source_locale, job.target_locale, { entityType: "concept", field: "long_content" }),
  };
  await db.transaction().execute(async (trx) => {
    const existing = await trx.selectFrom("concept_version_translation").selectAll()
      .where("concept_version_id", "=", row.id).where("locale", "=", job.target_locale).forUpdate().executeTakeFirst();
    const manual = new Set(existing?.manual_fields ?? []);
    const values = {
      name: manual.has("name") ? existing!.name : translated.name,
      aliases: manual.has("aliases") ? existing!.aliases : translated.aliases,
      summary: manual.has("summary") ? existing!.summary : translated.summary,
      body: manual.has("body") ? existing!.body : translated.body,
      status: manual.size > 0 ? existing!.status : "published" as const,
      source_hash: manual.size > 0 ? existing!.source_hash : hash(source),
      translated_by: manual.size > 0 ? existing!.translated_by : "libretranslate",
      manually_edited: manual.size > 0,
      manual_fields: [...manual],
    };
    if (existing) {
      await trx.updateTable("concept_version_translation").set({ ...values, updated_at: new Date() })
        .where("concept_version_id", "=", row.id).where("locale", "=", job.target_locale).execute();
    } else {
      // Si una correccion humana se inserta justo ahora, gana el conflicto.
      await trx.insertInto("concept_version_translation").values({ concept_version_id: row.id, locale: job.target_locale, ...values })
        .onConflict((oc) => oc.columns(["concept_version_id", "locale"]).doNothing()).execute();
    }
  });
}

async function backfillLabels(): Promise<void> {
  const rows = await db.selectFrom("concept_version as cv")
    .innerJoin("concept_head as h", "h.current_version_id", "cv.id")
    .leftJoin("concept_version_translation as cvt", (join) => join.onRef("cvt.concept_version_id", "=", "cv.id").on("cvt.locale", "=", "en"))
    .select(["cv.id", "cv.name", "cv.aliases", "cv.summary"]).where("cvt.concept_version_id", "is", null).execute();
  let cursor = 0;
  async function consume(): Promise<void> {
    while (cursor < rows.length) {
      const row = rows[cursor++]; if (!row) return;
      const name = await translate(row.name, "es", "en", { entityType: "concept", field: "entity_name" });
      await db.insertInto("concept_version_translation").values({ concept_version_id: row.id, locale: "en", name: name!, aliases: row.aliases,
        summary: row.summary, body: null, status: "needs_review", source_hash: hash({ name: row.name }), translated_by: "libretranslate-label", manually_edited: false })
        .onConflict((oc) => oc.columns(["concept_version_id", "locale"]).doNothing()).execute();
    }
  }
  await Promise.all(Array.from({ length: 4 }, consume));
}

async function translatePath(job: Job): Promise<void> {
  const path = await db.selectFrom("learning_path_version").selectAll().where("id", "=", job.target_version_id).executeTakeFirstOrThrow();
  const blocks = await db.selectFrom("learning_path_block").selectAll().where("path_version_id", "=", path.id).orderBy("position").execute();
  const uses = blocks.length === 0 ? [] : await db.selectFrom("learning_path_block_concept").selectAll().where("learning_path_block_id", "in", blocks.map((b) => b.id)).execute();
  const source = { title: path.title, description: path.description, prerequisites: path.prerequisites, learningOutcome: path.learning_outcome, blocks, uses };
  const translated = { title: (await translate(path.title, job.source_locale, job.target_locale, { entityType: "learning_path", field: "title", context: "Titulo breve de una ruta educativa tecnica", style: "natural, concise, technical" }))!, description: (await translate(path.description, job.source_locale, job.target_locale, { entityType: "learning_path", field: "short_description" }))!,
    prerequisites: await Promise.all(path.prerequisites.map(async (item) => (await translate(item, job.source_locale, job.target_locale, { entityType: "learning_path", field: "short_description" }))!)),
    learning_outcome: (await translate(path.learning_outcome, job.source_locale, job.target_locale, { entityType: "learning_path", field: "short_description" }))! };
  const translatedBlocks = await Promise.all(blocks.map(async (block) => ({ block_id: block.id, locale: job.target_locale,
    title: (await translate(block.title, job.source_locale, job.target_locale, { entityType: "learning_path_block", field: "title" }))!, intro: (await translate(block.intro, job.source_locale, job.target_locale, { entityType: "learning_path_block", field: "short_description" }))! })));
  const translatedUses = await Promise.all(uses.map(async (use) => ({ block_concept_id: use.id, locale: job.target_locale,
    context: (await translate(use.context, job.source_locale, job.target_locale, { entityType: "learning_path_relation", field: "relationship_label" }))! })));
  await db.transaction().execute(async (trx) => {
    const existing = await trx.selectFrom("learning_path_version_translation").select("manually_edited")
      .where("path_version_id", "=", path.id).where("locale", "=", job.target_locale).forUpdate().executeTakeFirst();
    if (existing?.manually_edited) return;
    await trx.insertInto("learning_path_version_translation").values({ path_version_id: path.id, locale: job.target_locale, ...translated,
      status: "published", source_hash: hash(source), translated_by: "libretranslate", manually_edited: false })
      .onConflict((oc) => oc.columns(["path_version_id", "locale"]).doUpdateSet({ ...translated, status: "published", source_hash: hash(source), translated_by: "libretranslate", manually_edited: false, updated_at: new Date() })
        .where("learning_path_version_translation.manually_edited", "=", false)).execute();
    if (translatedBlocks.length > 0) await trx.insertInto("learning_path_block_translation").values(translatedBlocks).onConflict((oc) => oc.columns(["block_id", "locale"]).doUpdateSet((eb) => ({ title: eb.ref("excluded.title"), intro: eb.ref("excluded.intro") }))).execute();
    if (translatedUses.length > 0) await trx.insertInto("learning_path_block_concept_translation").values(translatedUses).onConflict((oc) => oc.columns(["block_concept_id", "locale"]).doUpdateSet((eb) => ({ context: eb.ref("excluded.context") }))).execute();
  });
}

async function claim(): Promise<Job | undefined> {
  return db.transaction().execute(async (trx) => {
    const job = await trx.selectFrom("translation_job").select(["id", "target_type", "target_version_id", "source_locale", "target_locale", "attempts"])
      .where("status", "=", "pending").where("available_at", "<=", new Date())
      // Las rutas contienen la navegacion mas visible y antes quedaban detras
      // de todo el catalogo de conceptos durante una migracion masiva.
      .orderBy(sql`CASE WHEN target_type = 'learning_path' THEN 0 ELSE 1 END`)
      .orderBy("created_at").forUpdate().skipLocked().executeTakeFirst();
    if (!job) return undefined;
    await trx.updateTable("translation_job").set({ status: "processing", attempts: job.attempts + 1, updated_at: new Date() }).where("id", "=", job.id).execute();
    return job;
  });
}

export async function processOne(): Promise<boolean> {
  const job = await claim(); if (!job) return false;
  try {
    if (job.target_type === "concept") await translateConcept(job); else await translatePath(job);
    await db.updateTable("translation_job").set({ status: "completed", last_error: null, updated_at: new Date() }).where("id", "=", job.id).execute();
  } catch (cause) {
    const attempts = job.attempts + 1; const retry = attempts < 5;
    await db.updateTable("translation_job").set({ status: retry ? "pending" : "failed", attempts,
      available_at: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000), last_error: cause instanceof Error ? cause.message.slice(0, 1000) : "Error desconocido", updated_at: new Date() }).where("id", "=", job.id).execute();
    log("error", { event: "translation_failed", jobId: job.id, ...errorFields(cause) });
  }
  return true;
}

async function main(): Promise<void> {
  if (process.argv.includes("--labels")) { await backfillLabels(); return; }
  const once = process.argv.includes("--once");
  while (process.env["TRANSLATION_WORKER_STOP"] !== "true") {
    let processed = 0;
    while (processed < config.translationBatchSize && await processOne()) processed++;
    if (once) return;
    if (processed === 0) await delay(5_000);
  }
}

if (isEntrypoint(import.meta.url)) main().finally(closeDb);
