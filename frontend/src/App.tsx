import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError, asApiError, SESSION_EXPIRED_EVENT } from "./api/client.js";
import type { Domain, KnowledgeSpace, RelationType, User } from "./api/types.js";
import { AppContent } from "./components/AppContent.js";
import { AppHeader } from "./components/AppHeader.js";
import { buildRelationStyles } from "./relationStyle.js";
import { DEFAULT_DOMAIN, navigate, useRoute, type Route } from "./router.js";

const LAST_DOMAIN_KEY = "phoenix.last-domain";
const LAST_SPACE_KEY = "xpansive.knowledge-space";

/** Vistas que siguen perteneciendo a un dominio: las rutas de aprendizaje. */
function domainOf(route: Route): string | null {
  return route.view === "routes" || route.view === "route" || route.view === "route-editor"
    ? route.domain
    : null;
}

/**
 * Orquesta el estado global del shell. La navegación y la resolución de vistas
 * viven en módulos separados para que este componente solo coordine datos.
 */
export function App() {
  const route = useRoute();
  const [relationTypes, setRelationTypes] = useState<RelationType[]>([]);
  const [bootError, setBootError] = useState<ApiError | null>(null);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [knowledgeSpaces, setKnowledgeSpaces] = useState<KnowledgeSpace[]>([]);
  const [knowledgeSpace, setKnowledgeSpace] = useState(() => window.localStorage.getItem(LAST_SPACE_KEY) ?? "computer-science");
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [routesDomain, setRoutesDomain] = useState(
    () => window.localStorage.getItem(LAST_DOMAIN_KEY) ?? DEFAULT_DOMAIN,
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => window.matchMedia("(max-width: 900px)").matches || window.localStorage.getItem("phoenix.sidebar-collapsed") === "true",
  );

  useEffect(() => {
    const fromUrl = domainOf(route);
    if (fromUrl === null) return;
    setRoutesDomain(fromUrl);
    window.localStorage.setItem(LAST_DOMAIN_KEY, fromUrl);
  }, [route]);

  // El almacenamiento local y URLs antiguas pueden conservar `cs`, que ya no
  // es un área navegable. Cuando llega el catálogo real, se sustituye por la
  // primera área válida en vez de fabricar una opción huérfana en el selector.
  useEffect(() => {
    if (domains.length === 0 || domains.some((item) => item.code === routesDomain)) return;
    const fallback = domains[0]!.code;
    setRoutesDomain(fallback);
    window.localStorage.setItem(LAST_DOMAIN_KEY, fallback);
    if (route.view === "routes") navigate({ view: "routes", domain: fallback });
  }, [domains, route, routesDomain]);

  const loadDomains = useCallback(() => {
    api.domains(knowledgeSpace).then(setDomains).catch(() => setDomains([]));
  }, [knowledgeSpace]);

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null));
    api.knowledgeSpaces().then(setKnowledgeSpaces).catch(() => setKnowledgeSpaces([]));
    loadDomains();
  }, [loadDomains]);

  useEffect(() => {
    const clearExpiredSession = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, clearExpiredSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearExpiredSession);
  }, []);

  useEffect(() => {
    api.relationTypes(knowledgeSpace)
      .then((types) => {
        setRelationTypes(types);
        setBootError(null);
      })
      .catch((cause: unknown) => setBootError(asApiError(cause)));
  }, [knowledgeSpace]);

  const styles = useMemo(() => buildRelationStyles(relationTypes), [relationTypes]);

  function toggleSidebar(): void {
    setSidebarCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("phoenix.sidebar-collapsed", String(next));
      return next;
    });
  }

  return (
    <div className="app">
      <AppHeader
        route={route}
        routesDomain={routesDomain}
        domains={domains}
        knowledgeSpaces={knowledgeSpaces}
        knowledgeSpace={knowledgeSpace}
        onKnowledgeSpaceChanged={(code) => { setKnowledgeSpace(code); window.localStorage.setItem(LAST_SPACE_KEY, code); }}
        user={user}
        onSignedIn={setUser}
        onSignedOut={() => setUser(null)}
      />
      <AppContent
        route={route}
        domains={domains}
        knowledgeSpace={knowledgeSpace}
        styles={styles}
        user={user}
        bootError={bootError}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        onUserUpdated={setUser}
        onSignedOut={() => setUser(null)}
        onDomainsChanged={loadDomains}
      />
    </div>
  );
}
