/**
 * Proveedor local LibreTranslate. Se conserva como respaldo sin coste y como
 * modo por defecto cuando no hay clave de API configurada.
 *
 * LIMITACION CONOCIDA Y NO ARREGLABLE DESDE AQUI: su API es
 * `POST /translate {q, source, target}`. No hay hueco para el prompt, el
 * contexto, el glosario ni la salida estructurada, asi que este proveedor
 * traduce campo a campo y **descarta todo el contexto** que el pipeline
 * construye. Es exactamente la causa de las traducciones literales que motivaron
 * el refactor; se mantiene porque un despliegue sin clave debe seguir mostrando
 * algo, y porque la capa de validacion posterior si marca `needs_review` cuando
 * el resultado sale mal.
 */
import { config } from "../../config.js";
import type { TranslationProvider, TranslationRequest, TranslationResult } from "../prompt.js";

async function translateOne(
  text: string,
  sourceLocale: string,
  targetLocale: string,
  baseUrl: string,
  timeoutMs: number,
): Promise<string> {
  const response = await fetch(new URL("/translate", baseUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ q: text, source: sourceLocale, target: targetLocale, format: "text" }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`El traductor local respondio ${response.status}.`);

  let payload: { translatedText?: string };
  try {
    payload = (await response.json()) as { translatedText?: string };
  } catch (cause) {
    throw new Error("El traductor local devolvio JSON malformado.", { cause });
  }
  if (typeof payload.translatedText !== "string" || payload.translatedText.trim() === "") {
    throw new Error("El traductor local devolvio una respuesta malformada.");
  }
  return payload.translatedText;
}

export function createLibreTranslateProvider(options: {
  baseUrl: string;
  timeoutMs?: number;
}): TranslationProvider {
  const timeoutMs = options.timeoutMs ?? 30_000;
  return {
    name: "libretranslate",

    async translate(request: TranslationRequest): Promise<TranslationResult> {
      const fields: Record<string, string> = {};
      // Secuencial y no en paralelo: el traductor local es un unico proceso y
      // lanzarle todos los campos a la vez solo consigue que agote el tiempo.
      for (const field of request.fields) {
        fields[field.key] = await translateOne(
          field.text,
          request.sourceLocale,
          request.targetLocale,
          options.baseUrl,
          timeoutMs,
        );
      }
      return { fields, model: "argos" };
    },
  };
}

export function libreTranslateProviderFromConfig(): TranslationProvider {
  return createLibreTranslateProvider({
    baseUrl: config.translation.url,
    timeoutMs: config.translation.timeoutMs,
  });
}
