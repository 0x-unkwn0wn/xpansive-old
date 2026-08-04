import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type { Domain, LearningPathSummary } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor } from "../router.js";

interface Props {
  domain: string;
  domains: Domain[];
  canAdmin: boolean;
}

export function RoutesView({ domain, domains, canAdmin }: Props) {
  const [routes, setRoutes] = useState<LearningPathSummary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRoutes(null);
    setError(null);

    api
      .routes(domain)
      .then((items) => {
        if (!cancelled) setRoutes(items);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [domain]);

  if (error !== null) return <ErrorNotice title="No se pudieron cargar las rutas" cause={error} />;
  if (routes === null) return <p className="loading">Cargando…</p>;
  const area = domains.find((item) => item.code === domain);

  return (
    <div className="overview">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Área</span>
          <h1>{area?.name ?? domain}</h1>
          <p className="overview-lede">
            {area?.description || "Recorridos guiados sobre el catálogo compartido."}
          </p>
          <p className="section-note">
            Cada ruta ordena y encuadra conceptos; el contenido estable permanece en
            sus fichas compartidas.
          </p>
        </div>
        {canAdmin && (
          <a className="button is-primary" href={hrefFor({ view: "route-editor", domain, slug: null })}>
            Nueva ruta
          </a>
        )}
      </div>
      <a className="back-link" href={hrefFor({ view: "area", domain })}>← Portada del área</a>

      <section className="section">
        <h2 className="section-heading">Publicadas · {routes.length}</h2>
        {routes.length === 0 ? (
          <div className="empty">
            <p>Esta área todavía no tiene recorridos publicados.</p>
            {canAdmin && (
              <a className="button is-primary" href={hrefFor({ view: "route-editor", domain, slug: null })}>
                Crear la primera ruta
              </a>
            )}
          </div>
        ) : (
          <div className="route-cards">
            {routes.map((route) => (
              <article className="route-card" key={route.id}>
                <div>
                  <h3>{route.title}</h3>
                  <p>{route.description}</p>
                  <div className="route-card-meta"><span>{route.difficulty === "beginner" ? "Inicial" : route.difficulty === "intermediate" ? "Intermedio" : "Avanzado"}</span><span>{route.estimatedMinutes} min</span><span>{route.blockCount} bloques</span></div>
                </div>
                <div className="route-card-actions">
                  <a className="button" href={hrefFor({ view: "route", domain, slug: route.slug })}>
                    Abrir
                  </a>
                  {canAdmin && (
                    <a
                      className="button is-quiet"
                      href={hrefFor({ view: "route-editor", domain, slug: route.slug })}
                    >
                      Editar
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
