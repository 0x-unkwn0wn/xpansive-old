/**
 * Worker de traduccion.
 *
 * Reglas que no se negocian y que estan aqui, en un solo sitio, para que no se
 * puedan cumplir "casi":
 *
 *  - **Una correccion humana no se pisa NUNCA.** Ni por un job normal, ni por una
 *    regeneracion masiva. Se comprueba dos veces: al leer (los campos en
 *    `manual_fields` se conservan) y al escribir (la fila con estado `manual` o
 *    `reviewed` no se actualiza).
 *  - **Si el proveedor falla, no se escribe nada.** El original no se toca, la
 *    traduccion anterior se queda, el job se marca y se reintenta con espera.
 *  - **Si el contenido no cambio, no se traduce.** El hash del origen decide, y
 *    ahorra la peticion entera.
 *  - **Nada de esto ocurre al navegar.** El worker es un proceso aparte; la
 *    lectura solo consulta traducciones ya persistidas.
 */
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { sql, type Transaction } from "kysely";
import { config } from "../config.js";
import { resolveBody } from "../content/contentStore.js";
import { closeDb, db } from "../db/client.js";
import type { Database, TranslationStatus } from "../db/schema.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { errorFields, log } from "../lib/logger.js";
import { conceptContext, learningPathContext } from "./context.js";
import { loadGlossary, selectGlossaryFor } from "./glossary.js";
import { lookupMemory, memoryExamplesFor } from "./memory.js";
import type { TranslationField, TranslationProvider } from "./prompt.js";
import { resolveProvider } from "./providers/index.js";
import { canonicalConceptName } from "./canonicalTerms.js";
import { translateEntity, type TranslatedEntity } from "./translator.js";

interface Job {
  id: string;
  target_type: "concept" | "learning_path";
  target_version_id: string;
  source_locale: string;
  target_locale: string;
  attempts: number;
}

/** Estados que firma una persona. El worker los respeta siempre. */
const HUMAN_STATUSES: readonly TranslationStatus[] = ["manual", "reviewed"];

function isHuman(status: TranslationStatus | undefined): boolean {
  return status !== undefined && HUMAN_STATUSES.includes(status);
}

function hash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** Estado resultante: `published` si limpio, `needs_review` si algo chirria. */
function statusFor(result: TranslatedEntity): TranslationStatus {
  return result.needsReview ? "needs_review" : "published";
}

// ---------------------------------------------------------------------------
// Conceptos
// ---------------------------------------------------------------------------

interface ConceptWork {
  outcome: "translated" | "skipped_unchanged" | "skipped_human";
  result?: TranslatedEntity;
}

async function translateConcept(job: Job, provider: TranslationProvider): Promise<ConceptWork> {
  const row = await db
    .selectFrom("concept_version as cv")
    .innerJoin("concept as c", "c.id", "cv.concept_id")
    .selectAll("cv")
    .select("c.slug as conceptSlug")
    .where("cv.id", "=", job.target_version_id)
    .executeTakeFirstOrThrow();
  const body = await resolveBody(db, row.body, row.content_hash);
  const source = { name: row.name, aliases: row.aliases, summary: row.summary, body };
  const sourceHash = hash(source);

  const existing = await db
    .selectFrom("concept_version_translation")
    .selectAll()
    .where("concept_version_id", "=", row.id)
    .where("locale", "=", job.target_locale)
    .executeTakeFirst();

  // Una traduccion confirmada por una persona no la toca el worker aunque el
  // original haya cambiado. La proteccion por campo de `manual` no vale aqui:
  // `reviewed` afirma que alguien reviso la fila ENTERA, y una fila revisada con
  // `manual_fields` vacio se quedaria sin ninguna guarda. Que quede obsoleta
  // respecto al original es un problema editorial, y lo señala la auditoria.
  if (existing?.status === "reviewed") return { outcome: "skipped_human" };

  // Cache por hash del origen: mismo contenido y traduccion sana -> ni una
  // peticion. Una fila en `needs_review` si se reintenta: por eso esta ahi.
  if (
    existing !== undefined &&
    existing.source_hash === sourceHash &&
    existing.status !== "needs_review"
  ) {
    return { outcome: isHuman(existing.status) ? "skipped_human" : "skipped_unchanged" };
  }

  const manual = new Set(existing?.manual_fields ?? []);
  const { context, scope } = await conceptContext(db, row.id);

  const fields: TranslationField[] = [];
  if (!manual.has("name")) fields.push({ key: "name", kind: "name", text: row.name });
  if (!manual.has("aliases")) {
    row.aliases.forEach((alias, index) => {
      fields.push({ key: `aliases.${index}`, kind: "name", text: alias });
    });
  }
  if (!manual.has("summary") && row.summary !== null) {
    fields.push({ key: "summary", kind: "summary", text: row.summary });
  }
  if (!manual.has("body") && body !== null) {
    fields.push({ key: "body", kind: "body", text: body });
  }

  if (fields.length === 0) return { outcome: "skipped_human" };

  const result = await runTranslation(job, provider, context, scope, fields);
  const canonicalName = canonicalConceptName(row.conceptSlug, job.target_locale);
  if (canonicalName !== undefined && !manual.has("name")) result.fields.name = canonicalName;

  await db.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom("concept_version_translation")
      .selectAll()
      .where("concept_version_id", "=", row.id)
      .where("locale", "=", job.target_locale)
      .forUpdate()
      .executeTakeFirst();

    // Segunda guarda: entre la lectura y aqui alguien pudo corregir la fila.
    if (current?.status === "reviewed") return;
    if (isHuman(current?.status) && current !== undefined) {
      const stillManual = new Set(current.manual_fields);
      if (fields.every((field) => stillManual.has(field.key.split(".")[0] ?? field.key))) return;
    }

    const keep = new Set(current?.manual_fields ?? manual);
    const aliases = keep.has("aliases")
      ? (current?.aliases ?? row.aliases)
      : row.aliases.map((_, index) => result.fields[`aliases.${index}`] ?? row.aliases[index]!);

    const values = {
      name: keep.has("name") ? (current?.name ?? row.name) : (result.fields["name"] ?? row.name),
      aliases,
      summary: keep.has("summary") ? (current?.summary ?? null) : (result.fields["summary"] ?? null),
      body: keep.has("body") ? (current?.body ?? null) : (result.fields["body"] ?? null),
      status: keep.size > 0 ? ("manual" as const) : statusFor(result),
      source_hash: sourceHash,
      translated_by: result.providerName,
      manually_edited: keep.size > 0,
      manual_fields: [...keep],
      quality_flags: result.qualityFlags,
    };

    if (current !== undefined) {
      await trx
        .updateTable("concept_version_translation")
        .set({ ...values, updated_at: new Date() })
        .where("concept_version_id", "=", row.id)
        .where("locale", "=", job.target_locale)
        .execute();
    } else {
      // Si una correccion humana se inserta justo ahora, gana el conflicto.
      await trx
        .insertInto("concept_version_translation")
        .values({ concept_version_id: row.id, locale: job.target_locale, ...values })
        .onConflict((oc) => oc.columns(["concept_version_id", "locale"]).doNothing())
        .execute();
    }
  });

  return { outcome: "translated", result };
}

// ---------------------------------------------------------------------------
// Rutas de aprendizaje
// ---------------------------------------------------------------------------

async function translatePath(job: Job, provider: TranslationProvider): Promise<ConceptWork> {
  const path = await db
    .selectFrom("learning_path_version")
    .selectAll()
    .where("id", "=", job.target_version_id)
    .executeTakeFirstOrThrow();
  const blocks = await db
    .selectFrom("learning_path_block")
    .selectAll()
    .where("path_version_id", "=", path.id)
    .orderBy("position")
    .execute();
  const uses =
    blocks.length === 0
      ? []
      : await db
          .selectFrom("learning_path_block_concept")
          .selectAll()
          .where(
            "learning_path_block_id",
            "in",
            blocks.map((block) => block.id),
          )
          .execute();

  const source = {
    title: path.title,
    description: path.description,
    prerequisites: path.prerequisites,
    learningOutcome: path.learning_outcome,
    blocks: blocks.map((block) => ({ id: block.id, title: block.title, intro: block.intro })),
    uses: uses.map((use) => ({ id: use.id, context: use.context })),
  };
  const sourceHash = hash(source);

  const existing = await db
    .selectFrom("learning_path_version_translation")
    .selectAll()
    .where("path_version_id", "=", path.id)
    .where("locale", "=", job.target_locale)
    .executeTakeFirst();

  if (isHuman(existing?.status)) return { outcome: "skipped_human" };
  if (
    existing !== undefined &&
    existing.source_hash === sourceHash &&
    existing.status !== "needs_review"
  ) {
    return { outcome: "skipped_unchanged" };
  }

  const manual = new Set(existing?.manual_fields ?? []);
  const { context, scope } = await learningPathContext(db, path.id);

  const fields: TranslationField[] = [];
  if (!manual.has("title")) fields.push({ key: "title", kind: "title", text: path.title });
  if (!manual.has("description")) {
    fields.push({ key: "description", kind: "summary", text: path.description });
  }
  if (!manual.has("prerequisites")) {
    path.prerequisites.forEach((item, index) => {
      fields.push({ key: `prerequisites.${index}`, kind: "label", text: item });
    });
  }
  if (!manual.has("learning_outcome")) {
    fields.push({ key: "learning_outcome", kind: "summary", text: path.learning_outcome });
  }
  blocks.forEach((block, index) => {
    fields.push({ key: `blocks.${index}.title`, kind: "title", text: block.title });
    fields.push({ key: `blocks.${index}.intro`, kind: "summary", text: block.intro });
  });
  uses.forEach((use, index) => {
    fields.push({ key: `uses.${index}.context`, kind: "label", text: use.context });
  });

  if (fields.length === 0) return { outcome: "skipped_human" };

  const result = await runTranslation(job, provider, context, scope, fields);
  const pick = (key: string, fallback: string): string => result.fields[key] ?? fallback;

  await db.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom("learning_path_version_translation")
      .select(["status", "manual_fields"])
      .where("path_version_id", "=", path.id)
      .where("locale", "=", job.target_locale)
      .forUpdate()
      .executeTakeFirst();
    if (isHuman(current?.status)) return;

    const keep = new Set(current?.manual_fields ?? manual);
    const values = {
      title: keep.has("title") ? path.title : pick("title", path.title),
      description: keep.has("description") ? path.description : pick("description", path.description),
      prerequisites: keep.has("prerequisites")
        ? path.prerequisites
        : path.prerequisites.map((item, index) => pick(`prerequisites.${index}`, item)),
      learning_outcome: keep.has("learning_outcome")
        ? path.learning_outcome
        : pick("learning_outcome", path.learning_outcome),
      status: keep.size > 0 ? ("manual" as const) : statusFor(result),
      source_hash: sourceHash,
      translated_by: result.providerName,
      manually_edited: keep.size > 0,
      manual_fields: [...keep],
      quality_flags: result.qualityFlags,
    };

    await trx
      .insertInto("learning_path_version_translation")
      .values({ path_version_id: path.id, locale: job.target_locale, ...values })
      .onConflict((oc) =>
        oc
          .columns(["path_version_id", "locale"])
          .doUpdateSet({ ...values, updated_at: new Date() })
          .where("learning_path_version_translation.manually_edited", "=", false),
      )
      .execute();

    await writeBlockTranslations(trx, job, blocks, uses, pick);
  });

  return { outcome: "translated", result };
}

async function writeBlockTranslations(
  trx: Transaction<Database>,
  job: Job,
  blocks: readonly { id: string }[],
  uses: readonly { id: string }[],
  pick: (key: string, fallback: string) => string,
): Promise<void> {
  if (blocks.length > 0) {
    await trx
      .insertInto("learning_path_block_translation")
      .values(
        blocks.map((block, index) => ({
          block_id: block.id,
          locale: job.target_locale,
          title: pick(`blocks.${index}.title`, ""),
          intro: pick(`blocks.${index}.intro`, ""),
        })),
      )
      .onConflict((oc) =>
        oc.columns(["block_id", "locale"]).doUpdateSet((eb) => ({
          title: eb.ref("excluded.title"),
          intro: eb.ref("excluded.intro"),
        })),
      )
      .execute();
  }
  if (uses.length > 0) {
    await trx
      .insertInto("learning_path_block_concept_translation")
      .values(
        uses.map((use, index) => ({
          block_concept_id: use.id,
          locale: job.target_locale,
          context: pick(`uses.${index}.context`, ""),
        })),
      )
      .onConflict((oc) =>
        oc
          .columns(["block_concept_id", "locale"])
          .doUpdateSet((eb) => ({ context: eb.ref("excluded.context") })),
      )
      .execute();
  }
}

// ---------------------------------------------------------------------------
// Traduccion propiamente dicha
// ---------------------------------------------------------------------------

async function runTranslation(
  job: Job,
  provider: TranslationProvider,
  context: Parameters<typeof translateEntity>[0]["context"],
  scope: { spaceId?: string | undefined; domainIds: string[] },
  fields: TranslationField[],
): Promise<TranslatedEntity> {
  const texts = fields.map((field) => field.text);
  const [entries, memoryHits, memoryExamples] = await Promise.all([
    loadGlossary(db, {
      sourceLocale: job.source_locale,
      targetLocale: job.target_locale,
      spaceId: scope.spaceId,
      domainIds: scope.domainIds,
    }),
    lookupMemory(db, job.source_locale, job.target_locale, texts),
    memoryExamplesFor(db, job.source_locale, job.target_locale, texts),
  ]);

  const { terms, protectedTerms } = selectGlossaryFor(entries, texts);

  return translateEntity({
    provider,
    sourceLocale: job.source_locale,
    targetLocale: job.target_locale,
    context,
    fields,
    glossary: terms,
    protectedTerms,
    memoryHits: new Map([...memoryHits].map(([text, hit]) => [text, hit.targetText])),
    memoryExamples,
  });
}

// ---------------------------------------------------------------------------
// Cola
// ---------------------------------------------------------------------------

async function claim(): Promise<Job | undefined> {
  return db.transaction().execute(async (trx) => {
    const job = await trx
      .selectFrom("translation_job")
      .select([
        "id",
        "target_type",
        "target_version_id",
        "source_locale",
        "target_locale",
        "attempts",
      ])
      .where("status", "=", "pending")
      // `now()` de la BASE DE DATOS, no `new Date()` del proceso. `available_at`
      // lo genera Postgres, asi que compararlo con el reloj del cliente mete el
      // desfase entre las dos maquinas en la condicion: si el reloj de Postgres
      // va por delante, un job recien encolado no se reclama y el worker parece
      // no hacer nada. Se veia como un test intermitente y en produccion seria
      // un retraso silencioso, porque el worker puede correr en otro host.
      .where("available_at", "<=", sql<Date>`now()`)
      // Las rutas contienen la navegacion mas visible y antes quedaban detras
      // de todo el catalogo de conceptos durante una migracion masiva.
      .orderBy(sql`CASE WHEN target_type = 'learning_path' THEN 0 ELSE 1 END`)
      .orderBy("created_at")
      .forUpdate()
      .skipLocked()
      .executeTakeFirst();
    if (!job) return undefined;
    await trx
      .updateTable("translation_job")
      .set({ status: "processing", attempts: job.attempts + 1, updated_at: new Date() })
      .where("id", "=", job.id)
      .execute();
    return job;
  });
}

export async function processOne(provider: TranslationProvider = resolveProvider()): Promise<boolean> {
  const job = await claim();
  if (!job) return false;

  const startedAt = Date.now();
  try {
    const work =
      job.target_type === "concept"
        ? await translateConcept(job, provider)
        : await translatePath(job, provider);
    const durationMs = Date.now() - startedAt;

    await db
      .updateTable("translation_job")
      .set({
        status: "completed",
        last_error: null,
        provider: work.result?.providerName ?? provider.name,
        model: work.result?.model ?? null,
        input_tokens: work.result?.usage?.inputTokens ?? null,
        output_tokens: work.result?.usage?.outputTokens ?? null,
        duration_ms: durationMs,
        finished_at: new Date(),
        updated_at: new Date(),
      })
      .where("id", "=", job.id)
      .execute();

    // Se registra lo que sirve para operar y nada mas: ni el prompt, ni el
    // contenido, ni por supuesto la clave del proveedor.
    log("info", {
      event: "translation_completed",
      jobId: job.id,
      entityType: job.target_type,
      entityId: job.target_version_id,
      sourceLocale: job.source_locale,
      targetLocale: job.target_locale,
      outcome: work.outcome,
      provider: work.result?.providerName ?? provider.name,
      ...(work.result?.model === undefined ? {} : { model: work.result.model }),
      ...(work.result === undefined
        ? {}
        : {
            status: statusFor(work.result),
            qualityFlags: work.result.qualityFlags,
            reusedFromMemory: work.result.reusedKeys.length,
            inputTokens: work.result.usage?.inputTokens ?? null,
            outputTokens: work.result.usage?.outputTokens ?? null,
          }),
      durationMs,
    });
    return true;
  } catch (cause) {
    const attempts = job.attempts + 1;
    const retry = attempts < config.translation.maxAttempts;
    await db
      .updateTable("translation_job")
      .set({
        status: retry ? "pending" : "failed",
        attempts,
        available_at: new Date(Date.now() + Math.min(60, 2 ** attempts) * 60_000),
        last_error: cause instanceof Error ? cause.message.slice(0, 1000) : "Error desconocido",
        provider: provider.name,
        duration_ms: Date.now() - startedAt,
        finished_at: retry ? null : new Date(),
        updated_at: new Date(),
      })
      .where("id", "=", job.id)
      .execute();
    log("error", {
      event: "translation_failed",
      jobId: job.id,
      entityType: job.target_type,
      entityId: job.target_version_id,
      targetLocale: job.target_locale,
      attempts,
      willRetry: retry,
      provider: provider.name,
      durationMs: Date.now() - startedAt,
      ...errorFields(cause),
    });
    return true;
  }
}

async function main(): Promise<void> {
  const provider = resolveProvider();
  log("info", { event: "translation_worker_started", provider: provider.name });
  const once = process.argv.includes("--once");
  while (process.env["TRANSLATION_WORKER_STOP"] !== "true") {
    let processed = 0;
    while (processed < config.translation.batchSize && (await processOne(provider))) processed++;
    if (once) return;
    if (processed === 0) await delay(5_000);
  }
}

if (isEntrypoint(import.meta.url)) main().finally(closeDb);
