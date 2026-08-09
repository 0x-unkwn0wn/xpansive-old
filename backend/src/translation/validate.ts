/**
 * Validacion determinista de una traduccion ya producida.
 *
 * Barata a proposito: son comparaciones de texto, sin una segunda llamada de IA.
 * Corre en dos sitios y por eso vive aparte del worker: al traducir (para decidir
 * entre `published` y `needs_review`) y en la auditoria (para revisar lo que ya
 * esta guardado, sin gastar un token).
 *
 * El criterio de severidad es el que evita que la capa sea inutil por exceso de
 * celo:
 *   - `error`   — la traduccion esta rota de forma comprobable (se perdio codigo,
 *                 desaparecio un protocolo, quedo un marcador). Fuerza revision.
 *   - `warning` — algo que merece mirarse pero que tiene falsos positivos
 *                 razonables (un termino del glosario ausente, una tilde suelta).
 *                 Se anota y no bloquea.
 */
import { codeFragments, hasLeftoverToken } from "./protect.js";

export type FindingSeverity = "error" | "warning";

export interface Finding {
  /** Clave estable, apta para guardar en `quality_flags` y para agregar. */
  code: string;
  severity: FindingSeverity;
  field: string;
  detail: string;
}

export interface ValidationInput {
  field: string;
  source: string;
  translated: string;
  sourceLocale: string;
  targetLocale: string;
  /** Nombres propios que debian sobrevivir. */
  protectedTerms?: readonly string[];
  /** Terminologia preferente ya filtrada al texto. */
  glossary?: readonly { source: string; target: string; note?: string | null }[];
}

/** Palabras funcionales que en un texto ingles no aparecen por casualidad. */
const SPANISH_MARKERS =
  /\b(?:el|la|los|las|una|unos|unas|del|que|para|con|por|pero|como|cuando|donde|porque|desde|hasta|entre|sobre|tambien|siempre|puede|hace|tiene|son|est[aá]n)\b/giu;

const SPANISH_DIACRITICS = /[áéíóúñ¿¡]/iu;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/** Presencia como palabra completa, insensible a mayusculas. */
function containsTerm(text: string, term: string): boolean {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(term)}(?![\\p{L}\\p{N}])`,
    "iu",
  ).test(text);
}

/** Numeros y versiones: `1.1`, `3`, `404`, `2048`. Se comparan como multiconjunto. */
function numbers(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)*/gu) ?? []).sort();
}

function stripProtected(text: string): string {
  return text.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s)]+/gu, " ");
}

function countFences(text: string): number {
  return (text.match(/```/gu) ?? []).length;
}

function countHeadings(text: string): number {
  return (text.match(/^#{1,6}\s/gmu) ?? []).length;
}

/**
 * Comprueba un campo. Devuelve todos los hallazgos, no solo el primero: quien
 * revise necesita la lista completa para decidir si regenerar o corregir.
 */
export function validateField(input: ValidationInput): Finding[] {
  const findings: Finding[] = [];
  const { field, source, translated } = input;
  const add = (code: string, severity: FindingSeverity, detail: string): void => {
    findings.push({ code, severity, field, detail });
  };

  if (translated.trim() === "") {
    add("empty", "error", "La traduccion esta vacia.");
    return findings;
  }

  if (hasLeftoverToken(translated)) {
    add("placeholder_leftover", "error", "Quedo un marcador de contenido protegido sin restaurar.");
  }

  const sourceCode = codeFragments(source);
  const translatedCode = codeFragments(translated);
  const lostCode = sourceCode.filter((fragment) => !translatedCode.includes(fragment));
  if (lostCode.length > 0) {
    add(
      "code_lost",
      "error",
      `Desaparecio o cambio codigo protegido: ${lostCode.slice(0, 3).join(" | ")}`,
    );
  }

  if (countFences(source) !== countFences(translated)) {
    add("markdown_fences", "error", "El numero de delimitadores de bloque de codigo no coincide.");
  }
  if (countHeadings(source) !== countHeadings(translated)) {
    add("markdown_headings", "warning", "El numero de encabezados Markdown no coincide.");
  }

  for (const term of input.protectedTerms ?? []) {
    if (containsTerm(source, term) && !containsTerm(translated, term)) {
      add("protected_term_lost", "error", `El termino protegido "${term}" no esta en la traduccion.`);
    }
  }

  const sourceNumbers = numbers(stripProtected(source));
  const translatedNumbers = numbers(stripProtected(translated));
  const lostNumbers = sourceNumbers.filter((value) => {
    const index = translatedNumbers.indexOf(value);
    if (index === -1) return true;
    translatedNumbers.splice(index, 1);
    return false;
  });
  if (lostNumbers.length > 0) {
    add("numbers_lost", "error", `Se perdieron numeros o versiones: ${lostNumbers.join(", ")}`);
  }

  // Un texto corto puede legitimamente cambiar mucho de longitud; uno largo, no.
  const bare = stripProtected(source).trim().length;
  if (bare >= 80) {
    const ratio = stripProtected(translated).trim().length / bare;
    if (ratio < 0.45 || ratio > 2.4) {
      add("length_anomaly", "error", `La longitud cambio en una proporcion de ${ratio.toFixed(2)}.`);
    } else if (ratio < 0.65 || ratio > 1.7) {
      add("length_drift", "warning", `La longitud cambio en una proporcion de ${ratio.toFixed(2)}.`);
    }
  }

  if (input.sourceLocale !== input.targetLocale) {
    const visible = stripProtected(translated);
    if (input.targetLocale === "en") {
      const markers = visible.match(SPANISH_MARKERS) ?? [];
      if (markers.length >= 3) {
        add(
          "language_contamination",
          "error",
          `Quedan fragmentos en español: ${[...new Set(markers)].slice(0, 5).join(", ")}`,
        );
      } else if (markers.length > 0 || SPANISH_DIACRITICS.test(visible)) {
        add("language_residue", "warning", "Hay indicios de texto español en contenido ingles.");
      }
    }
    if (bare >= 40 && visible.trim() === stripProtected(source).trim()) {
      add("untranslated", "error", "La traduccion es identica al texto original.");
    }
  }

  for (const term of input.glossary ?? []) {
    if (term.source === term.target) continue;
    if (containsTerm(source, term.source) && !containsTerm(translated, term.target)) {
      // Una nota editorial con "nunca" convierte la preferencia en restriccion.
      // El resto sigue siendo advertencia porque puede ser polisémico.
      const mandatory = /\bnunca\b|\bnever\b/iu.test(term.note ?? "");
      add(
        "glossary_miss",
        mandatory ? "error" : "warning",
        `El glosario prefiere "${term.target}" para "${term.source}" y no aparece.`,
      );
    }
  }

  return findings;
}

/** Valida todos los campos de una entidad de golpe. */
export function validateFields(inputs: readonly ValidationInput[]): Finding[] {
  return inputs.flatMap((input) => validateField(input));
}

/** ¿Hay algo que obligue a revision humana? */
export function hasBlockingFinding(findings: readonly Finding[]): boolean {
  return findings.some((finding) => finding.severity === "error");
}

/** Etiquetas compactas para `quality_flags`, sin repetir. */
export function toQualityFlags(findings: readonly Finding[]): string[] {
  return [...new Set(findings.map((finding) => `${finding.field}:${finding.code}`))].sort();
}
