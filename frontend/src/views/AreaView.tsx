import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type { ConceptSummary, Domain, LearningPathSummary } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";
import { localizeDomain } from "../domainLocalization.js";
import { routeDifficultyLabel, routeTypeLabel } from "../routeMetadata.js";

interface Props { domain: string; domains: Domain[] }
interface AreaData { routes: LearningPathSummary[]; concepts: ConceptSummary[] }

export function AreaView({ domain, domains }: Props) {
  const { locale } = useI18n();
  const c = locale === "en" ? { area: "Area", fallback: "Guided paths through the shared catalog.", allPaths: "View all paths", paths: "paths", conceptsUsed: "concepts used", featured: "Featured paths", noPaths: "There are no published paths yet.", beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", start: "Start", concepts: "Concepts in this area", conceptsNote: "They are shared with other areas in the same knowledge space, without isolated copies.", concept: "Concept", error: "The area could not be opened", loading: "Loading…" } : { area: "Área", fallback: "Recorridos guiados sobre el catálogo compartido.", allPaths: "Ver todas las rutas", paths: "rutas", conceptsUsed: "conceptos usados", featured: "Rutas destacadas", noPaths: "Todavía no hay rutas publicadas.", beginner: "Inicial", intermediate: "Intermedio", advanced: "Avanzado", start: "Empezar", concepts: "Conceptos de esta área", conceptsNote: "Se comparten con las demás áreas de su espacio de conocimiento, sin copias aisladas.", concept: "Concepto", error: "No se pudo abrir el área", loading: "Cargando…" };
  const [data, setData] = useState<AreaData | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const area = domains.find((item) => item.code === domain);
  const localizedArea = area === undefined ? null : localizeDomain(area, locale);

  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    Promise.all([api.routes(domain), api.concepts({ status: "published", usedByDomain: domain })])
      .then(([routes, page]) => { if (!cancelled) setData({ routes, concepts: page.items }); })
      .catch((cause: unknown) => { if (!cancelled) setError(asApiError(cause)); });
    return () => { cancelled = true; };
  }, [domain]);

  if (error !== null) return <ErrorNotice title={c.error} cause={error} />;
  if (data === null) return <p className="loading">{c.loading}</p>;

  return <div className="overview area-landing">
    <header className="area-hero">
      <div><span className="eyebrow">{c.area} · {domain}</span><h1>{localizedArea?.name ?? domain}</h1><p className="overview-lede">{localizedArea?.description || c.fallback}</p></div>
      <a className="button is-primary" href={hrefFor({ view: "routes", domain })}>{c.allPaths}</a>
    </header>
    <div className="stats area-stats"><div className="stat"><span className="stat-value">{data.routes.length}</span><span className="stat-label">{c.paths}</span></div><div className="stat"><span className="stat-value">{data.concepts.length}</span><span className="stat-label">{c.conceptsUsed}</span></div></div>
    <section className="section"><h2 className="section-heading">{c.featured}</h2>{data.routes.length === 0 ? <p className="empty">{c.noPaths}</p> : <div className="route-cards">{data.routes.slice(0, 3).map((route) => <article className="route-card" key={route.id}><div><span className="eyebrow">{routeTypeLabel(route.type, locale)} · {routeDifficultyLabel(route.difficulty, locale)} · {route.estimatedMinutes} min</span><h3>{route.title}</h3><p>{route.description}</p></div><a className="button" href={hrefFor({ view: "route", domain, slug: route.slug })}>{c.start}</a></article>)}</div>}</section>
    <section className="section"><div className="section-heading-row"><div><h2 className="section-heading">{c.concepts}</h2><p className="section-note">{c.conceptsNote}</p></div></div><div className="area-concepts">{data.concepts.slice(0, 18).map((concept) => <a href={hrefFor({ view: "article", slug: concept.slug })} key={concept.id}><strong>{concept.name}</strong><span>{concept.kind?.label ?? c.concept}</span></a>)}</div></section>
  </div>;
}
