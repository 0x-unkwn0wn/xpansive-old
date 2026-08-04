import type { Request } from "express";

export const DEFAULT_LOCALE = "es";
export const SUPPORTED_LOCALES = ["es", "en"] as const;
export type SupportedLocale = typeof SUPPORTED_LOCALES[number];

export function localeFromRequest(req: Request): SupportedLocale {
  const query = typeof req.query["locale"] === "string" ? req.query["locale"].toLowerCase() : "";
  if (query === "es" || query === "en") return query;
  const preferred = req.acceptsLanguages(...SUPPORTED_LOCALES);
  return preferred === "en" ? "en" : "es";
}
