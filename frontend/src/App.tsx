import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError, asApiError, SESSION_EXPIRED_EVENT } from "./api/client.js";
import type { Domain, RelationType, User } from "./api/types.js";
import { AppContent } from "./components/AppContent.js";
import { AppHeader } from "./components/AppHeader.js";
import { buildRelationStyles } from "./relationStyle.js";
import { DEFAULT_DOMAIN, useRoute, type Route } from "./router.js";

const LAST_DOMAIN_KEY = "phoenix.last-domain";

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
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [routesDomain, setRoutesDomain] = useState(
    () => window.localStorage.getItem(LAST_DOMAIN_KEY) ?? DEFAULT_DOMAIN,
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => window.localStorage.getItem("phoenix.sidebar-collapsed") === "true",
  );

  useEffect(() => {
    const fromUrl = domainOf(route);
    if (fromUrl === null) return;
    setRoutesDomain(fromUrl);
    window.localStorage.setItem(LAST_DOMAIN_KEY, fromUrl);
  }, [route]);

  const loadDomains = useCallback(() => {
    api.domains().then(setDomains).catch(() => setDomains([]));
  }, []);

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null));
    loadDomains();
  }, [loadDomains]);

  useEffect(() => {
    const clearExpiredSession = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, clearExpiredSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearExpiredSession);
  }, []);

  useEffect(() => {
    api.relationTypes()
      .then((types) => {
        setRelationTypes(types);
        setBootError(null);
      })
      .catch((cause: unknown) => setBootError(asApiError(cause)));
  }, []);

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
        user={user}
        onSignedIn={setUser}
        onSignedOut={() => setUser(null)}
      />
      <AppContent
        route={route}
        domains={domains}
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
