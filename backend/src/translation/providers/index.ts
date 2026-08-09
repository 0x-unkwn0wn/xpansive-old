/** Selección de proveedores contextuales y su orden de respaldo. */
import { config } from "../../config.js";
import type { TranslationProvider } from "../prompt.js";
import { anthropicProviderFromConfig } from "./anthropic.js";
import { createFallbackProvider } from "./fallback.js";
import { libreTranslateProviderFromConfig } from "./libretranslate.js";
import { ollamaProviderFromConfig } from "./ollama.js";

export function resolveProvider(): TranslationProvider {
  switch (config.translation.provider) {
    case "ollama":
      return ollamaProviderFromConfig();
    case "anthropic": {
      const anthropic = anthropicProviderFromConfig();
      if (anthropic === undefined) {
        throw new Error("TRANSLATION_PROVIDER=anthropic exige ANTHROPIC_API_KEY.");
      }
      return anthropic;
    }
    case "libretranslate":
      return libreTranslateProviderFromConfig();
    case "auto": {
      const providers: TranslationProvider[] = [ollamaProviderFromConfig()];
      const anthropic = anthropicProviderFromConfig();
      if (anthropic !== undefined) providers.push(anthropic);
      return createFallbackProvider(providers);
    }
  }
}

export { createAnthropicProvider } from "./anthropic.js";
export { createFallbackProvider } from "./fallback.js";
export { createLibreTranslateProvider } from "./libretranslate.js";
export { createOllamaProvider } from "./ollama.js";
