/** Proveedor contextual local mediante la API HTTP de Ollama. */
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

interface OllamaResponse {
  model?: string;
  message?: { content?: string };
  prompt_eval_count?: number;
  eval_count?: number;
  error?: string;
}

export function createOllamaProvider(options: {
  baseUrl: string;
  model: string;
  contextTokens?: number;
  keepAlive?: string;
  timeoutMs?: number;
}): TranslationProvider {
  const name = `ollama:${options.model}`;
  return {
    name,
    async translate(request: TranslationRequest): Promise<TranslationResult> {
      const response = await fetch(new URL("/api/chat", options.baseUrl), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: options.model,
          stream: false,
          keep_alive: options.keepAlive ?? "10m",
          format: buildResponseSchema(request),
          messages: [
            { role: "system", content: buildSystemPrompt(request) },
            { role: "user", content: buildUserPrompt(request) },
          ],
          options: {
            temperature: 0,
            num_ctx: options.contextTokens ?? 8_192,
          },
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 900_000),
      });

      let payload: OllamaResponse;
      try {
        payload = (await response.json()) as OllamaResponse;
      } catch (cause) {
        throw new Error(`Ollama devolvió una respuesta que no es JSON (${response.status}).`, { cause });
      }
      if (!response.ok) {
        throw new Error(`Ollama respondió ${response.status}: ${payload.error ?? response.statusText}`);
      }
      const content = payload.message?.content;
      if (typeof content !== "string" || content.trim() === "") {
        throw new Error("Ollama devolvió una traducción vacía.");
      }

      let translated: unknown;
      try {
        translated = JSON.parse(content);
      } catch (cause) {
        throw new Error("Ollama no respetó la salida JSON estructurada.", { cause });
      }
      return {
        fields: parseTranslationPayload(translated, request),
        providerName: name,
        model: payload.model ?? options.model,
        usage: {
          inputTokens: payload.prompt_eval_count,
          outputTokens: payload.eval_count,
        },
      };
    },
  };
}

export function ollamaProviderFromConfig(): TranslationProvider {
  return createOllamaProvider({
    baseUrl: config.translation.ollamaUrl,
    model: config.translation.ollamaModel,
    contextTokens: config.translation.ollamaContextTokens,
    keepAlive: config.translation.ollamaKeepAlive,
    timeoutMs: config.translation.ollamaTimeoutMs,
  });
}
