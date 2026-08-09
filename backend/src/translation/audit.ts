/**
 * Auditoria de las traducciones ya guardadas.
 *
 *     npm run translations:audit -- --locale=en
 *     npm run translations:audit -- --locale=en --severity=error --json
 *
 * NO gasta un solo token del proveedor y NO modifica nada: recorre lo que hay en
 * la base, le pasa las mismas comprobaciones deterministas que usa el worker
 * (`validate.ts`) y emite un informe. Es la herramienta para decidir que merece
 * la pena regenerar antes de gastar dinero en regenerarlo.
 *
 * Que hay una sola implementacion de las comprobaciones es deliberado: si la
 * auditoria tuviera reglas propias, acabaria discrepando de lo que el worker
 * considera publicable.
 */
import { resolveBody } from "../content/contentStore.js";
import { closeDb, db } from "../db/client.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { loadGlossary, loadProtectedTerms, selectGlossaryFor, type GlossaryEntry } from "./glossary.js";
import { canonicalConceptName } from "./canonicalTerms.js";
import { SUPPORTED_LOCALES, type SupportedLocale } from "./locale.js";
import { validateField, type Finding, type FindingSeverity } from "./validate.js";

export interface AuditEntry {
  entityType: "concept" | "learning_path";
  /** Slug legible, para poder ir a la ficha sin buscar el UUID. */
  slug: string;
  versionId: string;
  status: string;
  findings: Finding[];
}

export interface AuditReport {
  locale: SupportedLocale;
  scanned: number;
  clean: number;
  withWarnings: number;
  withErrors: number;
  byCode: Record<string, number>;
  entries: AuditEntry[];
}

export interface AuditOptions {
  locale: SupportedLocale;
  /** Filtra el informe: `error` deja solo lo comprobablemente roto. */
  severity?: FindingSeverity | undefined;
  limit?: number | undefined;
}

async function auditConcepts(
  options: AuditOptions,
  protectedTerms: readonly string[],
  glossary: readonly GlossaryEntry[],
): Promise<AuditEntry[]> {
  const rows = await db
    .selectFrom("concept_version_translation as t")
    .innerJoin("concept_version as cv", "cv.id", "t.concept_version_id")
    .innerJoin("concept_head as h", "h.current_version_id", "cv.id")
    .innerJoin("concept as c", "c.id", "cv.concept_id")
    .select([
      "c.slug as slug",
      "t.concept_version_id as versionId",
      "t.status as status",
      "cv.name as sourceName",
      "cv.summary as sourceSummary",
      "cv.body as sourceBody",
      "cv.content_hash as sourceHashRef",
      "t.name as name",
      "t.summary as summary",
      "t.body as body",
    ])
    .where("t.locale", "=", options.locale)
    .orderBy("c.slug")
    .execute();

  const entries: AuditEntry[] = [];
  for (const row of rows) {
    const sourceBody = await resolveBody(db, row.sourceBody, row.sourceHashRef);
    const checks: { field: string; source: string | null; translated: string | null }[] = [
      { field: "name", source: row.sourceName, translated: row.name },
      { field: "summary", source: row.sourceSummary, translated: row.summary },
      { field: "body", source: sourceBody, translated: row.body },
    ];

    const findings = checks.flatMap(({ field, source, translated }) => {
      // Un campo sin original no se puede comparar, y un campo sin traducir es
      // un hueco conocido (respaldo al español), no un defecto de calidad.
      if (source === null || source.trim() === "" || translated === null) return [];
      const selected = selectGlossaryFor(glossary, [source]);
      return validateField({
        field,
        source,
        translated,
        sourceLocale: "es",
        targetLocale: options.locale,
        protectedTerms,
        glossary: selected.terms,
      });
    });

    const canonicalName = canonicalConceptName(row.slug, options.locale);
    if (canonicalName !== undefined && row.name !== canonicalName) {
      findings.push({
        code: "canonical_name",
        severity: "error",
        field: "name",
        detail: `El nombre canónico es "${canonicalName}", no "${row.name}".`,
      });
    }

    entries.push({
      entityType: "concept",
      slug: row.slug,
      versionId: row.versionId,
      status: row.status,
      findings,
    });
  }
  return entries;
}

async function auditPaths(
  options: AuditOptions,
  protectedTerms: readonly string[],
  glossary: readonly GlossaryEntry[],
): Promise<AuditEntry[]> {
  const rows = await db
    .selectFrom("learning_path_version_translation as t")
    .innerJoin("learning_path_version as v", "v.id", "t.path_version_id")
    .innerJoin("learning_path_head as h", "h.current_version_id", "v.id")
    .innerJoin("learning_path as p", "p.id", "h.path_id")
    .select([
      "p.slug as slug",
      "t.path_version_id as versionId",
      "t.status as status",
      "v.title as sourceTitle",
      "v.description as sourceDescription",
      "v.learning_outcome as sourceOutcome",
      "t.title as title",
      "t.description as description",
      "t.learning_outcome as learningOutcome",
    ])
    .where("t.locale", "=", options.locale)
    .orderBy("p.slug")
    .execute();

  return rows.map((row) => ({
    entityType: "learning_path" as const,
    slug: row.slug,
    versionId: row.versionId,
    status: row.status,
    findings: (
      [
        ["title", row.sourceTitle, row.title],
        ["description", row.sourceDescription, row.description],
        ["learning_outcome", row.sourceOutcome, row.learningOutcome],
      ] as const
    ).flatMap(([field, source, translated]) =>
      source.trim() === ""
        ? []
        : validateField({
            field,
            source,
            translated,
            sourceLocale: "es",
            targetLocale: options.locale,
            protectedTerms,
            glossary: selectGlossaryFor(glossary, [source]).terms,
          }),
    ),
  }));
}

export async function auditTranslations(options: AuditOptions): Promise<AuditReport> {
  const [protectedTerms, glossary] = await Promise.all([
    loadProtectedTerms(db, "es", options.locale),
    loadGlossary(db, { sourceLocale: "es", targetLocale: options.locale }),
  ]);
  const all = [
    ...(await auditPaths(options, protectedTerms, glossary)),
    ...(await auditConcepts(options, protectedTerms, glossary)),
  ];

  const byCode: Record<string, number> = {};
  for (const entry of all) {
    for (const finding of entry.findings) {
      byCode[finding.code] = (byCode[finding.code] ?? 0) + 1;
    }
  }

  const suspicious = all
    .map((entry) => ({
      ...entry,
      findings:
        options.severity === undefined
          ? entry.findings
          : entry.findings.filter((finding) => finding.severity === options.severity),
    }))
    .filter((entry) => entry.findings.length > 0);

  return {
    locale: options.locale,
    scanned: all.length,
    clean: all.filter((entry) => entry.findings.length === 0).length,
    withWarnings: all.filter((entry) => entry.findings.some((f) => f.severity === "warning")).length,
    withErrors: all.filter((entry) => entry.findings.some((f) => f.severity === "error")).length,
    byCode,
    entries: options.limit === undefined ? suspicious : suspicious.slice(0, options.limit),
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = process.argv.find((argument) => argument.startsWith(prefix));
  return match?.slice(prefix.length);
}

async function main(): Promise<void> {
  const locale = flag("locale") ?? "en";
  if (!SUPPORTED_LOCALES.includes(locale as SupportedLocale)) {
    throw new Error(`--locale debe ser uno de: ${SUPPORTED_LOCALES.join(", ")}.`);
  }
  const severity = flag("severity");
  if (severity !== undefined && severity !== "error" && severity !== "warning") {
    throw new Error("--severity debe ser error o warning.");
  }
  const rawLimit = flag("limit");

  const report = await auditTranslations({
    locale: locale as SupportedLocale,
    severity,
    limit: rawLimit === undefined ? undefined : Number(rawLimit),
  });

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(
    [
      `locale          ${report.locale}`,
      `scanned         ${report.scanned}`,
      `clean           ${report.clean}`,
      `with warnings   ${report.withWarnings}`,
      `with errors     ${report.withErrors}`,
      "",
      "hallazgos por tipo:",
      ...Object.entries(report.byCode)
        .sort((a, b) => b[1] - a[1])
        .map(([code, count]) => `  ${code.padEnd(24)}${count}`),
      "",
    ].join("\n"),
  );

  for (const entry of report.entries) {
    console.log(`${entry.entityType}/${entry.slug} [${entry.status}]`);
    for (const finding of entry.findings) {
      console.log(`  ${finding.severity.padEnd(8)}${finding.field.padEnd(16)}${finding.code}: ${finding.detail}`);
    }
    console.log("");
  }

  if (report.entries.length === 0) {
    console.log("No se encontraron traducciones sospechosas.");
  } else {
    console.log("La auditoria no modifica nada. Para regenerar: npm run translations:regenerate");
  }
}

if (isEntrypoint(import.meta.url)) main().finally(closeDb);
