/**
 * Glosario terminologico con ambito.
 *
 * Tres capas que se apilan, de menos a mas especifica:
 *
 *     global  ->  espacio de conocimiento  ->  dominio
 *
 * La mas especifica gana. Es lo que permite que "marco" sea `frame` en redes y
 * pueda ser otra cosa en un espacio futuro sin tocar codigo.
 *
 * IMPORTANTE: el glosario es AYUDA CONTEXTUAL, no sustitucion textual. Hasta la
 * 0038 los terminos se aplicaban como reemplazo ciego con marcadores, y eso es
 * justo lo que producia frases como «se interpreta at a higher layer»: `request`
 * significa cosas distintas fuera de HTTP, y quien decide es el contexto. Aqui
 * solo se seleccionan los terminos que aparecen en el texto y se le pasan al
 * traductor como preferencia.
 */
import type { Kysely, Transaction } from "kysely";
import type { Database, GlossaryEntryKind, TranslationScopeType } from "../db/schema.js";

export interface GlossaryEntry {
  sourceText: string;
  targetText: string;
  kind: GlossaryEntryKind;
  scopeType: TranslationScopeType;
  note: string | null;
}

export interface GlossaryScope {
  sourceLocale: string;
  targetLocale: string;
  /** Espacio de conocimiento de la entidad, si se conoce. */
  spaceId?: string | undefined;
  /** Areas que la estudian. Varias es normal desde la 0014. */
  domainIds?: readonly string[];
}

const SCOPE_RANK: Readonly<Record<TranslationScopeType, number>> = {
  global: 0,
  space: 1,
  domain: 2,
};

/**
 * Carga las entradas aplicables. Una sola consulta: el worker traduce una
 * entidad por peticion y no puede permitirse una consulta por termino.
 */
export async function loadGlossary(
  db: Kysely<Database>,
  scope: GlossaryScope,
): Promise<GlossaryEntry[]> {
  const scopeIds = [
    ...(scope.spaceId === undefined ? [] : [scope.spaceId]),
    ...(scope.domainIds ?? []),
  ];

  const rows = await db
    .selectFrom("translation_glossary")
    .select(["source_text", "target_text", "kind", "scope_type", "scope_id", "note"])
    .where("source_locale", "=", scope.sourceLocale)
    .where("target_locale", "=", scope.targetLocale)
    .where((eb) =>
      scopeIds.length === 0
        ? eb("scope_id", "is", null)
        : eb.or([eb("scope_id", "is", null), eb("scope_id", "in", scopeIds)]),
    )
    .execute();

  // La entrada mas especifica gana. `source_text` esta normalizado en minusculas
  // por la 0038, asi que la clave del mapa es directamente esa columna.
  const winner = new Map<string, GlossaryEntry>();
  for (const row of rows) {
    const entry: GlossaryEntry = {
      sourceText: row.source_text,
      targetText: row.target_text,
      kind: row.kind,
      scopeType: row.scope_type,
      note: row.note,
    };
    const key = `${row.kind}:${row.source_text}`;
    const current = winner.get(key);
    if (current === undefined || SCOPE_RANK[entry.scopeType] >= SCOPE_RANK[current.scopeType]) {
      winner.set(key, entry);
    }
  }
  return [...winner.values()];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/**
 * Presencia como palabra completa, admitiendo el plural.
 *
 * Los dos limites hacen falta: sin el izquierdo `red` casaria dentro de
 * `pared`, y sin el derecho `ip` casaria dentro de `ipsum` — que es justo el
 * caso de los acronimos de dos letras (IP, CI, CD), los mas faciles de meter
 * por error. El sufijo opcional deja pasar `paquetes` y `packets`, que siguen
 * siendo el mismo termino.
 */
function appearsIn(text: string, term: string): boolean {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(term)}(?:e?s)?(?![\\p{L}\\p{N}])`,
    "iu",
  ).test(text);
}

export interface SelectedGlossary {
  terms: { source: string; target: string; note?: string | null }[];
  protectedTerms: string[];
}

/**
 * Selecciona lo que de verdad aparece en el texto. Mandar el glosario entero
 * seria pagar tokens por terminologia que no viene a cuento, y ademas empuja al
 * modelo a colar terminos que el original no usa.
 */
export function selectGlossaryFor(
  entries: readonly GlossaryEntry[],
  texts: readonly string[],
  limits: { terms?: number; protectedTerms?: number } = {},
): SelectedGlossary {
  const haystack = texts.join("\n");
  const terms: SelectedGlossary["terms"] = [];
  const protectedTerms: string[] = [];

  const matched = entries
    // Los terminos protegidos bajan a dos caracteres porque los acronimos cortos
    // (IP, CI, CD) son precisamente los que hay que proteger; con los dos limites
    // de `appearsIn` no cuelan dentro de otra palabra.
    .filter(
      (entry) =>
        entry.sourceText.length >= (entry.kind === "protected" ? 2 : 3) &&
        appearsIn(haystack, entry.sourceText),
    )
    // Primero las expresiones largas: son las que de verdad desambiguan.
    .sort((a, b) => b.sourceText.length - a.sourceText.length);

  for (const entry of matched) {
    if (entry.kind === "protected") {
      if (protectedTerms.length < (limits.protectedTerms ?? 40)) protectedTerms.push(entry.targetText);
    } else if (terms.length < (limits.terms ?? 30)) {
      terms.push({ source: entry.sourceText, target: entry.targetText, note: entry.note });
    }
  }

  return { terms, protectedTerms };
}

/**
 * Todos los terminos protegidos del par de idiomas, sin filtrar por texto. La
 * auditoria los necesita completos para comprobar lo ya guardado.
 */
export async function loadProtectedTerms(
  db: Kysely<Database>,
  sourceLocale: string,
  targetLocale: string,
): Promise<string[]> {
  const rows = await db
    .selectFrom("translation_glossary")
    .select("target_text")
    .where("source_locale", "=", sourceLocale)
    .where("target_locale", "=", targetLocale)
    .where("kind", "=", "protected")
    .execute();
  return rows.map((row) => row.target_text);
}

/**
 * Registra una preferencia terminologica reutilizable a partir de una correccion
 * humana. Solo se llama con pares CLAROS —el nombre de un concepto, no una frase
 * entera—: convertir cualquier edicion en regla global es como el glosario se
 * llena de trozos de un texto concreto que luego contaminan todos los demas.
 */
export async function rememberGlossaryTerm(
  db: Kysely<Database> | Transaction<Database>,
  entry: {
    sourceLocale: string;
    targetLocale: string;
    sourceText: string;
    targetText: string;
    updatedBy?: string | null;
  },
): Promise<void> {
  const sourceText = entry.sourceText.trim().toLocaleLowerCase(entry.sourceLocale);
  const targetText = entry.targetText.trim();
  if (sourceText === "" || targetText === "") return;

  await db
    .insertInto("translation_glossary")
    .values({
      source_locale: entry.sourceLocale,
      target_locale: entry.targetLocale,
      source_text: sourceText,
      target_text: targetText,
      scope_type: "global",
      scope_id: null,
      kind: "term",
      note: null,
      updated_by: entry.updatedBy ?? null,
    })
    .onConflict((oc) =>
      oc
        .columns(["source_locale", "target_locale", "source_text"])
        .where("scope_id", "is", null)
        .doUpdateSet({
          target_text: targetText,
          updated_by: entry.updatedBy ?? null,
          updated_at: new Date(),
        }),
    )
    .execute();
}
