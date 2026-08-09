/**
 * Memoria de traduccion.
 *
 * Es lo minimo que hace falta para aprovechar el trabajo humano, y a proposito
 * NO es un gestor de traducciones: una tabla de expresiones ya traducidas por
 * una persona, con busqueda exacta por hash. Sin embeddings, sin base vectorial
 * y sin similitud semantica — eso seria infraestructura nueva para un catalogo
 * de doscientos conceptos.
 *
 * Se usa de dos formas:
 *   - **Reutilizacion exacta**: si la misma expresion ya la tradujo una persona,
 *     se aplica sin llamar al proveedor. Cuesta cero y es consistente.
 *   - **Referencia en el prompt**: unas pocas coincidencias viajan como ejemplo
 *     para que el modelo use la misma terminologia. Unas pocas, no cientos.
 *
 * Solo entra lo `manual` o `reviewed`. Si guardara lo generado, la memoria
 * propagaria sus propios errores y los volveria permanentes.
 */
import { createHash } from "node:crypto";
import { sql, type Kysely, type Transaction } from "kysely";
import type { Database } from "../db/schema.js";

/** Espacios colapsados y minusculas: la busqueda no debe depender del formato. */
export function normalizeForMemory(text: string): string {
  return text.trim().replace(/\s+/gu, " ").toLocaleLowerCase();
}

export function memoryHash(sourceLocale: string, targetLocale: string, text: string): string {
  return createHash("sha256")
    .update(`${sourceLocale}>${targetLocale}:${normalizeForMemory(text)}`)
    .digest("hex");
}

/** Una expresion demasiado larga no se reutiliza: nunca vuelve a aparecer igual. */
const MAX_MEMORY_LENGTH = 2000;

export interface MemoryHit {
  sourceText: string;
  targetText: string;
  field: string;
}

/**
 * Coincidencias exactas para los textos dados. Devuelve un mapa por texto
 * original para que quien llama decida si reutiliza o solo sugiere.
 */
export async function lookupMemory(
  db: Kysely<Database>,
  sourceLocale: string,
  targetLocale: string,
  texts: readonly string[],
): Promise<Map<string, MemoryHit>> {
  const candidates = texts.filter((text) => text.trim() !== "" && text.length <= MAX_MEMORY_LENGTH);
  if (candidates.length === 0) return new Map();

  const byHash = new Map<string, string>();
  for (const text of candidates) byHash.set(memoryHash(sourceLocale, targetLocale, text), text);

  const rows = await db
    .selectFrom("translation_memory")
    .select(["source_hash", "source_text", "target_text", "field"])
    .where("source_locale", "=", sourceLocale)
    .where("target_locale", "=", targetLocale)
    .where("source_hash", "in", [...byHash.keys()])
    .execute();

  const hits = new Map<string, MemoryHit>();
  for (const row of rows) {
    const original = byHash.get(row.source_hash);
    if (original === undefined) continue;
    hits.set(original, {
      sourceText: row.source_text,
      targetText: row.target_text,
      field: row.field,
    });
  }
  return hits;
}

/**
 * Ejemplos cortos y aprobados del mismo par de idiomas, para dar terminologia al
 * prompt. El limite es bajo por coste: son referencia, no un corpus.
 */
export async function memoryExamplesFor(
  db: Kysely<Database>,
  sourceLocale: string,
  targetLocale: string,
  texts: readonly string[],
  limit = 6,
): Promise<{ source: string; target: string }[]> {
  const haystack = normalizeForMemory(texts.join(" "));
  if (haystack === "") return [];

  const rows = await db
    .selectFrom("translation_memory")
    .select(["source_text", "target_text"])
    // Solo expresiones cortas: una frase larga no se repite entre entidades y
    // solo serviria para inflar el prompt.
    .where(sql<number>`length(source_text)`, "<=", 120)
    .where("source_locale", "=", sourceLocale)
    .where("target_locale", "=", targetLocale)
    .orderBy("updated_at", "desc")
    .limit(200)
    .execute();

  const relevant: { source: string; target: string }[] = [];
  for (const row of rows) {
    if (relevant.length >= limit) break;
    if (haystack.includes(normalizeForMemory(row.source_text))) {
      relevant.push({ source: row.source_text, target: row.target_text });
    }
  }
  return relevant;
}

export interface MemoryEntry {
  sourceLocale: string;
  targetLocale: string;
  field: string;
  sourceText: string;
  targetText: string;
  status?: "manual" | "reviewed";
  createdBy?: string | null;
}

/**
 * Guarda una traduccion humana. Idempotente por hash del origen: corregir dos
 * veces la misma expresion actualiza la fila, no crea una segunda.
 */
export async function rememberTranslation(
  db: Kysely<Database> | Transaction<Database>,
  entry: MemoryEntry,
): Promise<void> {
  const sourceText = entry.sourceText.trim();
  const targetText = entry.targetText.trim();
  if (sourceText === "" || targetText === "") return;
  if (sourceText.length > MAX_MEMORY_LENGTH || targetText.length > MAX_MEMORY_LENGTH) return;
  if (normalizeForMemory(sourceText) === normalizeForMemory(targetText)) return;

  await db
    .insertInto("translation_memory")
    .values({
      source_locale: entry.sourceLocale,
      target_locale: entry.targetLocale,
      field: entry.field,
      source_text: sourceText,
      target_text: targetText,
      source_hash: memoryHash(entry.sourceLocale, entry.targetLocale, sourceText),
      status: entry.status ?? "manual",
      created_by: entry.createdBy ?? null,
    })
    .onConflict((oc) =>
      oc.columns(["source_locale", "target_locale", "source_hash"]).doUpdateSet({
        target_text: targetText,
        field: entry.field,
        status: entry.status ?? "manual",
        created_by: entry.createdBy ?? null,
        updated_at: new Date(),
      }),
    )
    .execute();
}
