import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type { ConceptSummary, Domain, LearningPathSummary } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor } from "../router.js";

interface Props { domain: string; domains: Domain[] }
interface AreaData { routes: LearningPathSummary[]; concepts: ConceptSummary[] }

export function AreaView({ domain, domains }: Props) {
  const [data, setData] = useState<AreaData | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const area = domains.find((item) => item.code === domain);

  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    Promise.all([api.routes(domain), api.concepts({ status: "published", usedByDomain: domain })])
      .then(([routes, page]) => { if (!cancelled) setData({ routes, concepts: page.items }); })
      .catch((cause: unknown) => { if (!cancelled) setError(asApiError(cause)); });
    return () => { cancelled = true; };
  }, [domain]);

  if (error !== null) return <ErrorNotice title="No se pudo abrir el área" cause={error} />;
  if (data === null) return <p className="loading">Cargando…</p>;

  return <div className="overview area-landing">
    <header className="area-hero">
      <div><span className="eyebrow">Área · {domain}</span><h1>{area?.name ?? domain}</h1><p className="overview-lede">{area?.description || "Recorridos guiados sobre el catálogo compartido."}</p></div>
      <a className="button is-primary" href={hrefFor({ view: "routes", domain })}>Ver todas las rutas</a>
    </header>
    <div className="stats area-stats"><div className="stat"><span className="stat-value">{data.routes.length}</span><span className="stat-label">rutas</span></div><div className="stat"><span className="stat-value">{data.concepts.length}</span><span className="stat-label">conceptos usados</span></div></div>
    <section className="section"><h2 className="section-heading">Rutas destacadas</h2>{data.routes.length === 0 ? <p className="empty">Todavía no hay rutas publicadas.</p> : <div className="route-cards">{data.routes.slice(0, 3).map((route) => <article className="route-card" key={route.id}><div><span className="eyebrow">{route.difficulty === "beginner" ? "Inicial" : route.difficulty === "intermediate" ? "Intermedio" : "Avanzado"} · {route.estimatedMinutes} min</span><h3>{route.title}</h3><p>{route.description}</p></div><a className="button" href={hrefFor({ view: "route", domain, slug: route.slug })}>Empezar</a></article>)}</div>}</section>
    <section className="section"><div className="section-heading-row"><div><h2 className="section-heading">Conceptos de esta área</h2><p className="section-note">Son conceptos globales utilizados por sus rutas, no copias aisladas.</p></div></div><div className="area-concepts">{data.concepts.slice(0, 18).map((concept) => <a href={hrefFor({ view: "article", slug: concept.slug })} key={concept.id}><strong>{concept.name}</strong><span>{concept.kind?.label ?? "Concepto"}</span></a>)}</div></section>
  </div>;
}
