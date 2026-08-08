import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type Locale = "es" | "en";
const STORAGE_KEY = "phoenix.locale";
export const messages = {
  es: { home: "Inicio", map: "Mapa", routes: "Rutas", proposals: "Propuestas", admin: "Administración", routesOf: "Rutas de", language: "Idioma", spanish: "Español", english: "English" },
  en: { home: "Home", map: "Map", routes: "Paths", proposals: "Proposals", admin: "Administration", routesOf: "Paths for", language: "Language", spanish: "Español", english: "English" },
} as const;
type MessageKey = keyof typeof messages.es;

function initialLocale(): Locale {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "es" || stored === "en") return stored;
  return navigator.language.toLowerCase().startsWith("en") ? "en" : "es";
}

// Los componentes aislados (Storybook/tests) conservan el idioma historico.
// La aplicacion real siempre monta I18nProvider y detecta la preferencia.
const fallbackLocale: Locale = "es";
const Context = createContext<{ locale: Locale; t: (key: MessageKey) => string; setLocale: (locale: Locale) => void }>({
  locale: fallbackLocale,
  t: (key) => messages[fallbackLocale][key],
  setLocale(next) { window.localStorage.setItem(STORAGE_KEY, next); },
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, updateLocale] = useState(initialLocale);
  const value = useMemo(() => ({ locale, t: (key: MessageKey) => messages[locale][key], setLocale(next: Locale) {
    window.localStorage.setItem(STORAGE_KEY, next); document.documentElement.lang = next; updateLocale(next); window.location.reload();
  } }), [locale]);
  document.documentElement.lang = locale;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n() { return useContext(Context); }
export function requestedLocale(): Locale { return initialLocale(); }
