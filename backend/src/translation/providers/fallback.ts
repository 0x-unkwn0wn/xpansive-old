import { log } from "../../lib/logger.js";
import type { TranslationProvider, TranslationRequest, TranslationResult } from "../prompt.js";
import { hasBlockingFinding, validateField } from "../validate.js";

/** Prueba proveedores en orden. Solo avanza cuando el anterior falla técnicamente. */
export function createFallbackProvider(providers: readonly TranslationProvider[]): TranslationProvider {
  if (providers.length === 0) throw new Error("La cadena de traducción no tiene proveedores.");
  return {
    name: providers.map((provider) => provider.name).join(" -> "),
    async translate(request: TranslationRequest): Promise<TranslationResult> {
      const failures: string[] = [];
      for (const [index, provider] of providers.entries()) {
        try {
          const result = await provider.translate(request);
          const findings = request.fields.flatMap((field) => validateField({
            field: field.key,
            source: field.text,
            translated: result.fields[field.key] ?? "",
            sourceLocale: request.sourceLocale,
            targetLocale: request.targetLocale,
            protectedTerms: request.protectedTerms,
            glossary: request.glossary,
          }));
          if (hasBlockingFinding(findings)) {
            const detail = `La validación rechazó el resultado: ${findings
                .filter((finding) => finding.severity === "error")
                .map((finding) => `${finding.field}:${finding.code}`)
                .join(", ")}`;
            // Si hay un proveedor contextual de respaldo, se le da la
            // oportunidad de corregir el resultado. Si este es el último, se
            // conserva como `needs_review`: descartarlo y repetir exactamente
            // el mismo prompt solo atasca la cola sin mejorar la traducción.
            if (index < providers.length - 1) throw new Error(detail);
            log("warn", { event: "translation_validation_needs_review", provider: provider.name, detail });
            return { ...result, providerName: result.providerName ?? provider.name };
          }
          return { ...result, providerName: result.providerName ?? provider.name };
        } catch (cause) {
          const detail = cause instanceof Error ? cause.message : String(cause);
          failures.push(`${provider.name}: ${detail}`);
          log("warn", { event: "translation_provider_failed_over", provider: provider.name, detail });
        }
      }
      throw new Error(`Fallaron todos los proveedores contextuales: ${failures.join(" | ")}`);
    },
  };
}
