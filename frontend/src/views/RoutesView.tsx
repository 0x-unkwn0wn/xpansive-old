import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type { Domain, LearningPathSummary } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";
import { localizeDomain } from "../domainLocalization.js";
import { routeDifficultyLabel, routeTypeLabel } from "../routeMetadata.js";

interface Props {
  domain: string;
  domains: Domain[];
  canAdmin: boolean;
}

export function RoutesView({ domain, domains, canAdmin }: Props) {
  const { locale } = useI18n();
  const c = locale === "en" ? {
    error: "Learning paths could not be loaded", loading: "Loading…", area: "Area", fallback: "Guided paths through the shared catalog.",
    note: "Each path orders and frames concepts; stable content remains in their shared pages.", newPath: "New path", back: "← Area home",
    published: "Published", empty: "This area does not have any published paths yet.", first: "Create the first path", open: "Open", edit: "Edit",
    beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", blocks: "blocks",
  } : {
    error: "No se pudieron cargar las rutas", loading: "Cargando…", area: "Área", fallback: "Recorridos guiados sobre el catálogo compartido.",
    note: "Cada ruta ordena y encuadra conceptos; el contenido estable permanece en sus fichas compartidas.", newPath: "Nueva ruta", back: "← Portada del área",
    published: "Publicadas", empty: "Esta área todavía no tiene recorridos publicados.", first: "Crear la primera ruta", open: "Abrir", edit: "Editar",
    beginner: "Inicial", intermediate: "Intermedio", advanced: "Avanzado", blocks: "bloques",
  };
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

  if (error !== null) return <ErrorNotice title={c.error} cause={error} />;
  if (routes === null) return <p className="loading">{c.loading}</p>;
  const area = domains.find((item) => item.code === domain);
  const localizedArea = area === undefined ? null : localizeDomain(area, locale);

  return (
    <div className="overview">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{c.area}</span>
          <h1>{localizedArea?.name ?? domain}</h1>
          <p className="overview-lede">
            {localizedArea?.description || c.fallback}
          </p>
          <p className="section-note">
            {c.note}
          </p>
        </div>
        {canAdmin && (
          <a className="button is-primary" href={hrefFor({ view: "route-editor", domain, slug: null })}>
            {c.newPath}
          </a>
        )}
      </div>
      <a className="back-link" href={hrefFor({ view: "area", domain })}>{c.back}</a>

      <section className="section">
        <h2 className="section-heading">{c.published} · {routes.length}</h2>
        {routes.length === 0 ? (
          <div className="empty">
            <p>{c.empty}</p>
            {canAdmin && (
              <a className="button is-primary" href={hrefFor({ view: "route-editor", domain, slug: null })}>
                {c.first}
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
                  <div className="route-card-meta"><span>{routeTypeLabel(route.type, locale)}</span><span>{routeDifficultyLabel(route.difficulty, locale)}</span><span>{route.estimatedMinutes} min</span><span>{route.blockCount} {c.blocks}</span></div>
                </div>
                <div className="route-card-actions">
                  <a className="button" href={hrefFor({ view: "route", domain, slug: route.slug })}>
                    {c.open}
                  </a>
                  {canAdmin && (
                    <a
                      className="button is-quiet"
                      href={hrefFor({ view: "route-editor", domain, slug: route.slug })}
                    >
                      {c.edit}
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
