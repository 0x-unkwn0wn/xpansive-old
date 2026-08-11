import { useEffect, useState } from "react";
import { api, asApiError } from "../api/client.js";
import type { SearchResult } from "../api/types.js";
import { hrefFor, navigate } from "../router.js";
import { useI18n } from "../i18n.js";

export function SearchView({ initialQuery, knowledgeSpace }: { initialQuery: string; knowledgeSpace: string }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const [query, setQuery] = useState(initialQuery);
  const [items, setItems] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setQuery(initialQuery);
    if (initialQuery.trim().length < 2) { setItems([]); return; }
    let active = true; setLoading(true); setError(null);
    api.search(initialQuery, { space: knowledgeSpace }).then((result) => { if (active) setItems(result.items); }).catch((cause) => { if (active) setError(asApiError(cause).message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialQuery, knowledgeSpace]);
  return <section className="discovery-page">
    <span className="eyebrow">{en ? "Discovery" : "Descubrimiento"}</span>
    <h1>{en ? "Search knowledge" : "Buscar conocimiento"}</h1>
    <p className="overview-lede">{en ? "Find published concepts across the graph, wherever they live." : "Encuentra conceptos publicados en el grafo, vivan donde vivan."}</p>
    <form className="search-form" role="search" onSubmit={(event) => { event.preventDefault(); navigate({ view: "search", q: query.trim() }); }}>
      <label htmlFor="search-q">{en ? "Concepts" : "Conceptos"}</label>
      <div className="action-row"><input id="search-q" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={en ? "e.g. Kubernetes" : "p. ej. Kubernetes"}/><button className="button is-primary" type="submit">{en ? "Search" : "Buscar"}</button></div>
    </form>
    {loading && <p className="loading">{en ? "Searching…" : "Buscando…"}</p>}
    {error && <p className="notice is-error">{error}</p>}
    {!loading && !error && initialQuery.length >= 2 && items.length === 0 && <p className="empty">{en ? "No published concepts match." : "No hay conceptos publicados que coincidan."}</p>}
    <ul className="search-results">{items.map((item) => <li key={item.id}>
      <a className="search-result" href={hrefFor({ view: "article", slug: item.slug })}>
        <span className="search-result-heading"><strong>{item.title}</strong><span className="tag">{item.knowledgeSpace.name}</span></span>
        {item.summary && <span className="search-result-summary">{item.summary}</span>}
        {item.areas.length > 0 && <span className="search-result-areas">{item.areas.map((area) => <span className="tag is-quiet" key={area.code}>{area.name}</span>)}</span>}
      </a>
    </li>)}</ul>
  </section>;
}
