/**
 * Orquestacion de una traduccion completa de UNA entidad.
 *
 * El orden no es casual:
 *
 *   1. memoria    — lo que ya tradujo una persona no se vuelve a pagar ni a
 *                   arriesgar. Si todos los campos estan en memoria, no hay
 *                   llamada al proveedor.
 *   2. proteccion — el codigo, las URLs y los enlaces salen del texto antes de
 *                   que nadie los toque.
 *   3. proveedor  — UNA operacion con todos los campos de la entidad. Que el
 *                   titulo, el resumen y el cuerpo viajen juntos es lo que evita
 *                   que cada uno elija una traduccion distinta del mismo termino.
 *   4. restaurar  — y fallar en vez de entregar un texto con marcadores sueltos.
 *   5. validar    — comprobaciones deterministas, sin una segunda llamada de IA.
 *
 * No escribe en la base de datos: eso es del worker. Asi se puede probar entero
 * con un proveedor simulado y sin Postgres.
 */
import { protect, restore } from "./protect.js";
import {
  type MemoryExample,
  type TranslationContext,
  type TranslationField,
  type TranslationProvider,
  type TranslationRequest,
  type TranslationUsage,
} from "./prompt.js";
import { hasBlockingFinding, toQualityFlags, validateField, type Finding } from "./validate.js";

export type {
  MemoryExample,
  TranslationContext,
  TranslationField,
  TranslationFieldKind,
  TranslationProvider,
  TranslationRequest,
  TranslationResult,
  TranslationUsage,
  GlossaryTerm,
  RelatedConcept,
} from "./prompt.js";

export {
  buildResponseSchema,
  buildSystemPrompt,
  buildUserPrompt,
  parseTranslationPayload,
  TRANSLATION_RULES,
} from "./prompt.js";

/** Tope duro por entidad. Por encima de esto el problema es editorial, no tecnico. */
const MAX_CHARACTERS = 100_000;

export interface TranslateEntityInput {
  provider: TranslationProvider;
  sourceLocale: string;
  targetLocale: string;
  context: TranslationContext;
  fields: readonly TranslationField[];
  glossary: readonly { source: string; target: string; note?: string | null }[];
  protectedTerms: readonly string[];
  /** Coincidencias exactas ya traducidas por una persona, por texto original. */
  memoryHits?: ReadonlyMap<string, string>;
  /** Ejemplos que viajan en el prompt como referencia terminologica. */
  memoryExamples?: readonly MemoryExample[];
}

export interface TranslatedEntity {
  /** Traduccion por clave de campo. Siempre trae todas las claves pedidas. */
  fields: Record<string, string>;
  findings: Finding[];
  qualityFlags: string[];
  /** `true` si algo obliga a revision humana antes de darla por buena. */
  needsReview: boolean;
  /** Claves servidas desde la memoria, sin llamar al proveedor. */
  reusedKeys: string[];
  providerName: string;
  model?: string | undefined;
  usage?: TranslationUsage | undefined;
}

/**
 * Prepara la peticion sin ejecutarla. Se exporta para poder comprobar en un test
 * que el contexto, el glosario y las reglas llegan de verdad al traductor.
 */
export function buildTranslationRequest(
  input: TranslateEntityInput,
  maskedFields: readonly TranslationField[],
): TranslationRequest {
  return {
    sourceLocale: input.sourceLocale,
    targetLocale: input.targetLocale,
    context: input.context,
    fields: [...maskedFields],
    glossary: [...input.glossary],
    protectedTerms: [...input.protectedTerms],
    memory: [...(input.memoryExamples ?? [])],
  };
}

export async function translateEntity(input: TranslateEntityInput): Promise<TranslatedEntity> {
  const total = input.fields.reduce((sum, field) => sum + field.text.length, 0);
  if (total > MAX_CHARACTERS) {
    throw new Error(`La entidad supera el limite de traduccion de ${MAX_CHARACTERS} caracteres.`);
  }

  const memoryHits = input.memoryHits ?? new Map<string, string>();
  const translated: Record<string, string> = {};
  const reusedKeys: string[] = [];
  const pending: TranslationField[] = [];

  for (const field of input.fields) {
    if (field.text.trim() === "") {
      // Un campo vacio se queda vacio: mandarlo al traductor solo consigue que
      // devuelva una frase inventada.
      translated[field.key] = field.text;
      continue;
    }
    const remembered = memoryHits.get(field.text);
    if (remembered !== undefined) {
      translated[field.key] = remembered;
      reusedKeys.push(field.key);
      continue;
    }
    pending.push(field);
  }

  let providerModel: string | undefined;
  let resultProviderName: string | undefined;
  let usage: TranslationUsage | undefined;

  if (pending.length > 0) {
    const masked = pending.map((field) => ({ field, guarded: protect(field.text) }));
    const request = buildTranslationRequest(
      input,
      masked.map(({ field, guarded }) => ({ ...field, text: guarded.text })),
    );

    const result = await input.provider.translate(request);
    providerModel = result.model;
    resultProviderName = result.providerName;
    usage = result.usage;

    for (const { field, guarded } of masked) {
      const raw = result.fields[field.key];
      if (raw === undefined) {
        throw new Error(`El traductor no devolvio el campo "${field.key}".`);
      }
      translated[field.key] = restore(raw, guarded.values);
    }
  }

  const findings = input.fields.flatMap((field) =>
    // Los campos servidos desde memoria tambien se validan: una correccion
    // humana antigua puede haber quedado obsoleta respecto al original de hoy.
    validateField({
      field: field.key,
      source: field.text,
      translated: translated[field.key] ?? "",
      sourceLocale: input.sourceLocale,
      targetLocale: input.targetLocale,
      protectedTerms: input.protectedTerms,
      glossary: input.glossary,
    }),
  );
  const effectiveProviderName = resultProviderName ?? input.provider.name;
  if (effectiveProviderName === "libretranslate") {
    findings.push({
      code: "non_contextual_provider",
      severity: "error",
      field: "entity",
      detail: "LibreTranslate no admite contexto ni glosario; requiere revisión humana.",
    });
  }

  return {
    fields: translated,
    findings,
    qualityFlags: toQualityFlags(findings),
    needsReview: hasBlockingFinding(findings),
    reusedKeys,
    providerName: effectiveProviderName,
    model: providerModel,
    usage,
  };
}
