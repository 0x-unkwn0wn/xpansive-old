import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
import { App } from "./App.js";
import { ErrorBoundary } from "./components/ErrorBoundary.js";
import "./styles.css";
import { I18nProvider } from "./i18n.js";
import { migrateLegacyHash } from "./router.js";

migrateLegacyHash();

const container = document.getElementById("root");
if (container === null) throw new Error("No existe #root en index.html");

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <I18nProvider><App /></I18nProvider>
    </ErrorBoundary>
  </StrictMode>,
);
