/**
 * Proveedor de traduccion sobre la Messages API de Claude.
 *
 * POR QUE HAY UN PROVEEDOR NUEVO Y NO SOLO UN PROMPT MEJOR. El encargo pedia no
 * cambiar de proveedor salvo limitacion tecnica objetiva, y aqui la hay: la API
 * de LibreTranslate es `POST /translate {q, source, target}`. No admite prompt,
 * ni contexto, ni glosario, ni salida estructurada — no es que el modelo sea
 * flojo, es que **no existe el canal** por el que mandarle nada de lo que este
 * refactor necesita. Todo lo que el codigo anterior construia se descartaba
 * antes de la peticion. LibreTranslate se conserva como respaldo local y por
 * defecto sin clave (ver `libretranslate.ts`); la calidad que pide el encargo
 * solo se puede alcanzar por aqui.
 *
 * Se usa salida estructurada (`output_config.format`) para no depender de
 * parsear texto libre: o vuelve el objeto con todas las claves, o se lanza y el
 * job se reintenta sin tocar la traduccion anterior.
 */
import Anthropic from "@anthropic-ai/sdk";
import { config } from "../../config.js";
import {
  buildResponseSchema,
  buildSystemPrompt,
  buildUserPrompt,
  parseTranslationPayload,
  type TranslationProvider,
  type TranslationRequest,
  type TranslationResult,
} from "../prompt.js";

/**
 * Presupuesto de salida. Una traduccion nunca es mucho mas larga que el
 * original, asi que se dimensiona sobre el texto de entrada con margen y con un
 * tope: si el modelo se pasa, es que se puso a escribir algo que no le pedimos.
 */
function maxTokensFor(request: TranslationRequest): number {
  const characters = request.fields.reduce((total, field) => total + field.text.length, 0);
  // ~4 caracteres por token, x2 de margen para expansion y estructura JSON.
  return Math.min(32_000, Math.max(2_048, Math.ceil((characters / 4) * 2) + 1_024));
}

export function createAnthropicProvider(options: {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
}): TranslationProvider {
  const client = new Anthropic({
    apiKey: options.apiKey,
    timeout: options.timeoutMs ?? 120_000,
    maxRetries: options.maxRetries ?? 2,
  });

  return {
    name: `anthropic:${options.model}`,

    async translate(request: TranslationRequest): Promise<TranslationResult> {
      const response = await client.messages.create({
        model: options.model,
        max_tokens: maxTokensFor(request),
        // El prompt de sistema es identico para todas las entidades del mismo
        // tipo, asi que la cache de prefijo del proveedor acierta en la segunda.
        system: [
          {
            type: "text",
            text: buildSystemPrompt(request),
            cache_control: { type: "ephemeral" },
          },
        ],
        output_config: {
          format: {
            type: "json_schema",
            schema: buildResponseSchema(request),
          },
        },
        messages: [{ role: "user", content: buildUserPrompt(request) }],
      });

      if (response.stop_reason === "refusal") {
        throw new Error("El traductor rechazo el contenido por politica de seguridad.");
      }
      if (response.stop_reason === "max_tokens") {
        throw new Error("La traduccion se corto por limite de tokens de salida.");
      }

      const text = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("");
      if (text.trim() === "") {
        throw new Error("El traductor devolvio una respuesta vacia.");
      }

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch (cause) {
        throw new Error("El traductor devolvio JSON malformado.", { cause });
      }

      return {
        fields: parseTranslationPayload(payload, request),
        model: response.model,
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    },
  };
}

/** Construye el proveedor a partir de la configuracion. `undefined` si no hay clave. */
export function anthropicProviderFromConfig(): TranslationProvider | undefined {
  const apiKey = config.translation.anthropicApiKey;
  if (apiKey === undefined) return undefined;
  return createAnthropicProvider({
    apiKey,
    model: config.translation.model,
    timeoutMs: config.translation.timeoutMs,
  });
}
