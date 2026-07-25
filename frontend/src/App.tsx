import { useEffect, useMemo, useState } from "react";
import { api, ApiError, setActingUser } from "./api/client.js";
import type { RelationType, User } from "./api/types.js";
import { ConceptIndex } from "./components/ConceptIndex.js";
import { UserSwitcher } from "./components/UserSwitcher.js";
import { buildRelationStyles } from "./relationStyle.js";
import { hrefFor, useRoute } from "./router.js";
import { ArticleView } from "./views/ArticleView.js";
import { GraphMapView } from "./views/GraphMapView.js";
import { OverviewView } from "./views/OverviewView.js";
import { ProposalView } from "./views/ProposalView.js";
import { ProposalsView } from "./views/ProposalsView.js";
import { ProposeView } from "./views/ProposeView.js";

/** El usuario elegido sobrevive a recargar la pagina; no es sesion, es comodidad. */
const ACTOR_KEY = "phoenix.actingUserId";

export function App() {
  const route = useRoute();
  const [users, setUsers] = useState<User[]>([]);
  const [relationTypes, setRelationTypes] = useState<RelationType[]>([]);
  const [actingUserId, setActingUserId] = useState<string | null>(
    () => window.localStorage.getItem(ACTOR_KEY),
  );
  const [bootError, setBootError] = useState<string | null>(null);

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
      .catch((cause: unknown) => {
        setBootError(
          cause instanceof ApiError
            ? cause.message
            : "La API no responde en http://localhost:3001. Arrancala con \"npm run dev\" desde la raiz.",
        );
      });
  }, [route.domain]);

  const styles = useMemo(() => buildRelationStyles(relationTypes), [relationTypes]);
  const activeSlug =
    route.view === "article"
      ? route.slug
      : route.view === "propose"
        ? route.slug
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
        <div className="notice is-error">
          <h2>Sin conexion con la API</h2>
          <p>{bootError}</p>
        </div>
      ) : route.view === "map" ? (
        <GraphMapView domain={route.domain} styles={styles} />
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
            ) : (
              <OverviewView domain={route.domain} />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
