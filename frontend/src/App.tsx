import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { api, ApiError, asApiError, setActingUser } from "./api/client.js";
import type { RelationType, User } from "./api/types.js";
import { ConceptIndex } from "./components/ConceptIndex.js";
import { ErrorNotice } from "./components/ErrorNotice.js";
import { UserSwitcher } from "./components/UserSwitcher.js";
import { buildRelationStyles } from "./relationStyle.js";
import { hrefFor, useRoute } from "./router.js";
import { ArticleView } from "./views/ArticleView.js";
import { OverviewView } from "./views/OverviewView.js";
import { ProposalView } from "./views/ProposalView.js";
import { ProposalsView } from "./views/ProposalsView.js";
import { ProposeView } from "./views/ProposeView.js";

/**
 * El mapa se carga aparte porque arrastra Cytoscape, que es la mitad del peso de
 * la aplicacion. Quien entra a leer un articulo no deberia pagar el motor de
 * layout de un grafo que no va a ver.
 */
const GraphMapView = lazy(() =>
  import("./views/GraphMapView.js").then((m) => ({ default: m.GraphMapView })),
);

/** El usuario elegido sobrevive a recargar la pagina; no es sesion, es comodidad. */
const ACTOR_KEY = "phoenix.actingUserId";

export function App() {
  const route = useRoute();
  const [users, setUsers] = useState<User[]>([]);
  const [relationTypes, setRelationTypes] = useState<RelationType[]>([]);
  const [actingUserId, setActingUserId] = useState<string | null>(
    () => window.localStorage.getItem(ACTOR_KEY),
  );
  const [bootError, setBootError] = useState<ApiError | null>(null);

  // El id viaja en X-User-Id en cada peticion. Se fija antes de cargar nada.
  setActingUser(actingUserId);

  useEffect(() => {
    if (actingUserId === null) window.localStorage.removeItem(ACTOR_KEY);
    else window.localStorage.setItem(ACTOR_KEY, actingUserId);
    setActingUser(actingUserId);
  }, [actingUserId]);

  useEffect(() => {
    Promise.all([api.users(), api.relationTypes(route.domain)])
      .then(([loadedUsers, loadedTypes]) => {
        setUsers(loadedUsers);
        setRelationTypes(loadedTypes);
        setBootError(null);
      })
      // El mensaje de "la API no responde" ya lo pone el cliente, que es quien
      // distingue un fallo de red de un error del servidor.
      .catch((cause: unknown) => {
        setBootError(asApiError(cause));
      });
  }, [route.domain]);

  const styles = useMemo(() => buildRelationStyles(relationTypes), [relationTypes]);
  const activeSlug =
    route.view === "article"
      ? route.slug
      : route.view === "propose"
        ? route.slug
        : route.view === "propose-relation"
          ? route.triple.sourceSlug
          : null;
  const actingUser = users.find((user) => user.id === actingUserId) ?? null;

  return (
    <div className="app">
      <header className="topbar">
        <a className="wordmark" href={hrefFor({ view: "index", domain: route.domain })}>
          Phoenix<span className="dot">·</span>
          <span className="wordmark-tail">Knowledge</span>
        </a>

        <nav className="topbar-nav" aria-label="Vistas">
          <a
            className="navlink"
            href={hrefFor({ view: "index", domain: route.domain })}
            aria-current={route.view === "index" ? "page" : undefined}
          >
            Dominio
          </a>
          <a
            className="navlink"
            href={hrefFor({ view: "map", domain: route.domain })}
            aria-current={route.view === "map" ? "page" : undefined}
          >
            Mapa
          </a>
          <a
            className="navlink"
            href={hrefFor({ view: "proposals", domain: route.domain })}
            aria-current={
              route.view === "proposals" || route.view === "proposal" ? "page" : undefined
            }
          >
            Propuestas
          </a>
        </nav>

        <div className="topbar-spacer" />

        <UserSwitcher
          users={users}
          actingUserId={actingUserId}
          onChange={setActingUserId}
        />
      </header>

      {bootError !== null ? (
        <ErrorNotice title="Sin conexion con la API" cause={bootError} />
      ) : route.view === "map" ? (
        <Suspense fallback={<p className="loading">Cargando el mapa…</p>}>
          <GraphMapView domain={route.domain} styles={styles} />
        </Suspense>
      ) : (
        <div className="layout">
          <ConceptIndex domain={route.domain} activeSlug={activeSlug} />
          <main className="content">
            {route.view === "article" ? (
              <ArticleView domain={route.domain} slug={route.slug} styles={styles} />
            ) : route.view === "proposals" ? (
              <ProposalsView domain={route.domain} />
            ) : route.view === "proposal" ? (
              <ProposalView
                domain={route.domain}
                id={route.id}
                actingUser={actingUser}
              />
            ) : route.view === "propose" ? (
              <ProposeView
                domain={route.domain}
                kind={route.kind}
                slug={route.slug}
                actingUser={actingUser}
              />
            ) : route.view === "propose-relation" ? (
              <ProposeView
                domain={route.domain}
                kind={route.kind}
                slug={null}
                triple={route.triple}
                actingUser={actingUser}
              />
            ) : (
              <OverviewView domain={route.domain} />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
