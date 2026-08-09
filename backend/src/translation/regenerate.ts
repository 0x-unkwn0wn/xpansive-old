/**
 * Regeneracion de traducciones existentes con el pipeline nuevo.
 *
 *     npm run translations:regenerate -- --locale=en --dry-run
 *     npm run translations:regenerate -- --locale=en --limit=50 --domain=redes
 *
 * NO traduce: encola. Reutiliza la cola y el worker que ya existen, que es lo
 * que permite controlar el coste por lotes (`--limit`) y revisar la calidad
 * antes de seguir. Con `--run` procesa lo encolado en el mismo proceso, para no
 * tener que abrir otra terminal en local.
 *
 * La regla de oro: **por defecto nunca toca `manual` ni `reviewed`**. Para
 * saltarsela hace falta `--force-human`, que se llama asi a proposito para que
 * nadie lo teclee por costumbre.
 */
import { closeDb, db } from "../db/client.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { log } from "../lib/logger.js";
import { SUPPORTED_LOCALES, type SupportedLocale } from "./locale.js";
import { processOne } from "./worker.js";

/** Marca que invalida la cache por hash: obliga al worker a traducir de nuevo. */
const FORCE_HASH = "pending-regeneration";

export interface RegenerateOptions {
  locale: SupportedLocale;
  dryRun: boolean;
  limit?: number | undefined;
  /** Codigo del espacio de conocimiento. */
  space?: string | undefined;
  /** Codigo del dominio. */
  domain?: string | undefined;
  /** Slug de un concepto concreto. */
  concept?: string | undefined;
  /** Incluir tambien las que ya estaban marcadas para revision. */
  includeNeedsReview: boolean;
  /**
   * Incluir lo que NUNCA se ha traducido. Hace falta despues de sembrar o de
   * importar contenido: ahi no hay ninguna fila que "regenerar", solo huecos.
   */
  includeMissing: boolean;
  /** PELIGROSO: regenera encima de correcciones humanas. */
  forceHuman: boolean;
}

export interface RegenerateSummary {
  found: number;
  /** Entidades publicadas sin ninguna traduccion en el locale destino. */
  missing: number;
  eligible: number;
  skippedManual: number;
  skippedReviewed: number;
  skippedNeedsReview: number;
  wouldRegenerate: number;
  regenerated: number;
  failed: number;
}

interface Candidate {
  targetType: "concept" | "learning_path";
  versionId: string;
  /** Estado de la traduccion, o `missing` si todavia no existe ninguna. */
  status: string;
  label: string;
}

/** ¿Hay que acotar por area o por espacio? */
function isScoped(options: RegenerateOptions): boolean {
  return options.domain !== undefined || options.space !== undefined;
}

/**
 * Conceptos candidatos. Se filtran por el area o el espacio que los ESTUDIA:
 * un concepto no pertenece a un dominio desde la 0014, asi que `--domain` es una
 * lente sobre las rutas que lo usan, igual que `?usedByDomain=` en la API.
 */
async function conceptCandidates(options: RegenerateOptions): Promise<Candidate[]> {
  let query = db
    .selectFrom("concept_version_translation as t")
    .innerJoin("concept_version as cv", "cv.id", "t.concept_version_id")
    .innerJoin("concept_head as h", "h.current_version_id", "cv.id")
    .innerJoin("concept as c", "c.id", "cv.concept_id")
    .select(["t.concept_version_id as versionId", "t.status as status", "c.slug as label"])
    .where("t.locale", "=", options.locale);

  if (options.concept !== undefined) query = query.where("c.slug", "=", options.concept);

  if (isScoped(options)) {
    const domain = options.domain;
    const space = options.space;
    query = query.where((eb) =>
      eb.exists(
        eb
          .selectFrom("learning_path_block_concept as use")
          .innerJoin("learning_path_block as block", "block.id", "use.learning_path_block_id")
          .innerJoin("learning_path_version as v", "v.id", "block.path_version_id")
          .innerJoin("learning_path_head as ph", "ph.current_version_id", "v.id")
          .innerJoin("learning_path as p", "p.id", "ph.path_id")
          .innerJoin("domain as d", "d.id", "p.domain_id")
          .innerJoin("knowledge_space as s", "s.id", "d.knowledge_space_id")
          .select("use.id")
          .whereRef("use.concept_id", "=", "cv.concept_id")
          .$if(domain !== undefined, (qb) => qb.where("d.code", "=", domain!))
          .$if(space !== undefined, (qb) => qb.where("s.code", "=", space!)),
      ),
    );
  }

  const rows = await query.orderBy("c.slug").execute();
  return rows.map((row) => ({
    targetType: "concept" as const,
    versionId: row.versionId,
    status: row.status,
    label: row.label,
  }));
}

async function pathCandidates(options: RegenerateOptions): Promise<Candidate[]> {
  // `--concept` selecciona un concepto, no una ruta: filtrar rutas por el slug de
  // un concepto seria una respuesta distinta a la que se pidio.
  if (options.concept !== undefined) return [];

  let query = db
    .selectFrom("learning_path_version_translation as t")
    .innerJoin("learning_path_version as v", "v.id", "t.path_version_id")
    .innerJoin("learning_path_head as h", "h.current_version_id", "v.id")
    .innerJoin("learning_path as p", "p.id", "h.path_id")
    .innerJoin("domain as d", "d.id", "p.domain_id")
    .innerJoin("knowledge_space as s", "s.id", "d.knowledge_space_id")
    .select(["t.path_version_id as versionId", "t.status as status", "p.slug as label"])
    .where("t.locale", "=", options.locale);

  if (options.domain !== undefined) query = query.where("d.code", "=", options.domain);
  if (options.space !== undefined) query = query.where("s.code", "=", options.space);

  const rows = await query.orderBy("p.slug").execute();
  return rows.map((row) => ({
    targetType: "learning_path" as const,
    versionId: row.versionId,
    status: row.status,
    label: row.label,
  }));
}

/**
 * Conceptos publicados SIN traduccion en el locale destino.
 *
 * No son "regenerables" —no hay nada que regenerar— pero son el caso que queda
 * despues de sembrar o importar: contenido vivo con el hueco en ingles. Sin
 * esto, un catalogo recien sembrado no tendria ninguna forma de traducirse.
 */
async function missingConceptCandidates(options: RegenerateOptions): Promise<Candidate[]> {
  let query = db
    .selectFrom("concept as c")
    .innerJoin("concept_head as h", "h.concept_id", "c.id")
    .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
    .leftJoin("concept_version_translation as t", (join) =>
      join.onRef("t.concept_version_id", "=", "cv.id").on("t.locale", "=", options.locale),
    )
    .select(["cv.id as versionId", "c.slug as label"])
    .where("t.concept_version_id", "is", null)
    .where("cv.status", "=", "published");

  if (options.concept !== undefined) query = query.where("c.slug", "=", options.concept);

  if (isScoped(options)) {
    const domain = options.domain;
    const space = options.space;
    query = query.where((eb) =>
      eb.exists(
        eb
          .selectFrom("learning_path_block_concept as use")
          .innerJoin("learning_path_block as block", "block.id", "use.learning_path_block_id")
          .innerJoin("learning_path_version as v", "v.id", "block.path_version_id")
          .innerJoin("learning_path_head as ph", "ph.current_version_id", "v.id")
          .innerJoin("learning_path as p", "p.id", "ph.path_id")
          .innerJoin("domain as d", "d.id", "p.domain_id")
          .innerJoin("knowledge_space as s", "s.id", "d.knowledge_space_id")
          .select("use.id")
          .whereRef("use.concept_id", "=", "cv.concept_id")
          .$if(domain !== undefined, (qb) => qb.where("d.code", "=", domain!))
          .$if(space !== undefined, (qb) => qb.where("s.code", "=", space!)),
      ),
    );
  }

  const rows = await query.orderBy("c.slug").execute();
  return rows.map((row) => ({
    targetType: "concept" as const,
    versionId: row.versionId,
    status: "missing",
    label: row.label,
  }));
}

/** Rutas publicadas sin traduccion en el locale destino. */
async function missingPathCandidates(options: RegenerateOptions): Promise<Candidate[]> {
  if (options.concept !== undefined) return [];

  let query = db
    .selectFrom("learning_path as p")
    .innerJoin("learning_path_head as h", "h.path_id", "p.id")
    .innerJoin("learning_path_version as v", "v.id", "h.current_version_id")
    .innerJoin("domain as d", "d.id", "p.domain_id")
    .innerJoin("knowledge_space as s", "s.id", "d.knowledge_space_id")
    .leftJoin("learning_path_version_translation as t", (join) =>
      join.onRef("t.path_version_id", "=", "v.id").on("t.locale", "=", options.locale),
    )
    .select(["v.id as versionId", "p.slug as label"])
    .where("t.path_version_id", "is", null);

  if (options.domain !== undefined) query = query.where("d.code", "=", options.domain);
  if (options.space !== undefined) query = query.where("s.code", "=", options.space);

  const rows = await query.orderBy("p.slug").execute();
  return rows.map((row) => ({
    targetType: "learning_path" as const,
    versionId: row.versionId,
    status: "missing",
    label: row.label,
  }));
}

export async function planRegeneration(options: RegenerateOptions): Promise<{
  summary: RegenerateSummary;
  eligible: Candidate[];
}> {
  const candidates = [
    ...(await conceptCandidates(options)),
    ...(await pathCandidates(options)),
    ...(options.includeMissing
      ? [...(await missingConceptCandidates(options)), ...(await missingPathCandidates(options))]
      : []),
  ];

  const summary: RegenerateSummary = {
    found: candidates.length,
    missing: candidates.filter((candidate) => candidate.status === "missing").length,
    eligible: 0,
    skippedManual: 0,
    skippedReviewed: 0,
    skippedNeedsReview: 0,
    wouldRegenerate: 0,
    regenerated: 0,
    failed: 0,
  };

  const eligible: Candidate[] = [];
  for (const candidate of candidates) {
    if (candidate.status === "manual" && !options.forceHuman) {
      summary.skippedManual++;
      continue;
    }
    if (candidate.status === "reviewed" && !options.forceHuman) {
      summary.skippedReviewed++;
      continue;
    }
    if (candidate.status === "needs_review" && !options.includeNeedsReview) {
      summary.skippedNeedsReview++;
      continue;
    }
    if (options.limit !== undefined && eligible.length >= options.limit) continue;
    eligible.push(candidate);
  }

  summary.eligible = eligible.length;
  summary.wouldRegenerate = eligible.length;
  return { summary, eligible };
}

/**
 * Encola. Invalida la cache por hash de las filas afectadas: sin eso el worker
 * veria el mismo origen de siempre y se saltaria el trabajo, que es exactamente
 * lo que la cache existe para hacer en el caso normal.
 */
export async function enqueueRegeneration(
  options: RegenerateOptions,
  eligible: readonly Candidate[],
): Promise<void> {
  if (eligible.length === 0) return;

  await db.transaction().execute(async (trx) => {
    const conceptIds = eligible.filter((c) => c.targetType === "concept").map((c) => c.versionId);
    const pathIds = eligible.filter((c) => c.targetType === "learning_path").map((c) => c.versionId);

    if (conceptIds.length > 0) {
      await trx
        .updateTable("concept_version_translation")
        .set({ source_hash: FORCE_HASH, updated_at: new Date() })
        .where("concept_version_id", "in", conceptIds)
        .where("locale", "=", options.locale)
        .execute();
    }
    if (pathIds.length > 0) {
      await trx
        .updateTable("learning_path_version_translation")
        .set({ source_hash: FORCE_HASH, updated_at: new Date() })
        .where("path_version_id", "in", pathIds)
        .where("locale", "=", options.locale)
        .execute();
    }

    for (const candidate of eligible) {
      await trx
        .insertInto("translation_job")
        .values({
          target_type: candidate.targetType,
          target_version_id: candidate.versionId,
          source_locale: "es",
          target_locale: options.locale,
          last_error: null,
        })
        .onConflict((oc) =>
          oc.columns(["target_type", "target_version_id", "target_locale"]).doUpdateSet({
            status: "pending",
            attempts: 0,
            available_at: new Date(),
            last_error: null,
            updated_at: new Date(),
          }),
        )
        .execute();
    }
  });
}

export async function regenerate(options: RegenerateOptions): Promise<RegenerateSummary> {
  const { summary, eligible } = await planRegeneration(options);
  if (options.dryRun) return summary;

  await enqueueRegeneration(options, eligible);
  summary.regenerated = eligible.length;

  const failed = await db
    .selectFrom("translation_job")
    .select((eb) => eb.fn.countAll<number>().as("total"))
    .where("status", "=", "failed")
    .where("target_locale", "=", options.locale)
    .executeTakeFirstOrThrow();
  summary.failed = Number(failed.total);
  return summary;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = process.argv.find((argument) => argument.startsWith(prefix));
  if (match !== undefined) return match.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  const next = index === -1 ? undefined : process.argv[index + 1];
  return next !== undefined && !next.startsWith("--") ? next : undefined;
}

function has(name: string): boolean {
  return process.argv.some((argument) => argument === `--${name}`);
}

export function parseOptions(): RegenerateOptions {
  const locale = flag("locale") ?? "en";
  if (!SUPPORTED_LOCALES.includes(locale as SupportedLocale)) {
    throw new Error(`--locale debe ser uno de: ${SUPPORTED_LOCALES.join(", ")}.`);
  }
  const rawLimit = flag("limit");
  const limit = rawLimit === undefined ? undefined : Number(rawLimit);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    throw new Error("--limit debe ser un entero positivo.");
  }
  return {
    locale: locale as SupportedLocale,
    dryRun: has("dry-run"),
    limit,
    space: flag("space"),
    domain: flag("domain"),
    concept: flag("concept"),
    // `--only-generated` es el comportamiento por defecto y el flag existe para
    // poder escribirlo; lo que hace falta pedir explicitamente es lo contrario.
    includeNeedsReview: !has("only-generated") && !has("skip-needs-review"),
    includeMissing: has("include-missing") || has("all"),
    forceHuman: has("force-human"),
  };
}

function report(summary: RegenerateSummary, options: RegenerateOptions): void {
  const lines = [
    `locale                ${options.locale}`,
    `found                 ${summary.found}`,
    ...(options.includeMissing ? [`sin traducir          ${summary.missing}`] : []),
    `eligible              ${summary.eligible}`,
    `skipped manual        ${summary.skippedManual}`,
    `skipped reviewed      ${summary.skippedReviewed}`,
    `skipped needs_review  ${summary.skippedNeedsReview}`,
    `would regenerate      ${summary.wouldRegenerate}`,
  ];
  if (!options.dryRun) {
    lines.push(`regenerated (queued)  ${summary.regenerated}`, `failed jobs pending   ${summary.failed}`);
  }
  console.log(lines.join("\n"));
}

async function main(): Promise<void> {
  const options = parseOptions();
  if (options.forceHuman && !options.dryRun) {
    console.warn(
      "AVISO: --force-human regenera encima de correcciones humanas. Se perderan.",
    );
  }
  const summary = await regenerate(options);
  report(summary, options);

  if (options.dryRun) {
    console.log("\n(dry-run: no se ha escrito nada en la base de datos)");
    return;
  }
  if (has("run")) {
    log("info", { event: "translation_regenerate_run", queued: summary.regenerated });
    let processed = 0;
    while (processed < summary.regenerated && (await processOne())) processed++;
    console.log(`\nprocesados            ${processed}`);
  } else if (summary.regenerated > 0) {
    console.log("\nEjecuta `npm run translate` para procesar la cola.");
  }
}

if (isEntrypoint(import.meta.url)) main().finally(closeDb);
