/**
 * Indice lateral de conceptos, agrupado por clasificacion.
 *
 * Es el CATALOGO ENTERO, no el de un dominio: desde la 0014 un concepto no
 * pertenece a ninguno, y partir la lista por dominios seria volver a afirmar lo
 * contrario en la unica pantalla que se ve siempre.
 *
 * Se agrupa por `concept_kind` porque es la unica taxonomia que el modelo
 * declara, y ordenar decenas de conceptos alfabeticamente sin mas no ayuda a
 * nadie a orientarse. El buscador usa el mismo criterio que el filtro `q` de la
 * API: nombre, slug y alias.
 */
import { useEffect, useMemo, useState } from "react";
import { api, describeError } from "../api/client.js";
import type { ConceptSummary, Domain } from "../api/types.js";
import { localizeDomainName } from "../domainLocalization.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";

const INDEX_COPY = {
  es: { nav: "Índice de conceptos", show: "Mostrar índice de conceptos", hide: "Ocultar índice de conceptos", index: "Índice", propose: "Proponer un concepto", area: "Área", allAreas: "Todas las áreas", search: "Buscar nombre, slug o alias", searchLabel: "Buscar conceptos", loadError: "No se pudo cargar el índice.", empty: "Ningún concepto coincide con estos filtros.", unclassified: "Sin clasificar" },
  en: { nav: "Concept index", show: "Show concept index", hide: "Hide concept index", index: "Index", propose: "Propose a concept", area: "Area", allAreas: "All areas", search: "Search by name, slug or alias", searchLabel: "Search concepts", loadError: "The index could not be loaded.", empty: "No concepts match these filters.", unclassified: "Unclassified" },
} as const;

const ENGLISH_KINDS: Record<string, string> = { abstract_concept: "Concepts", algorithm: "Algorithms", language: "Languages", operating_system: "Operating systems", protocol: "Protocols", tool: "Tools", vulnerability: "Vulnerabilities", attack: "Attacks", technique: "Techniques", platform: "Platforms", standard: "Standards" };

interface Props {
  knowledgeSpace: string;
  activeSlug: string | null;
  /** Sin sesion, el indice es solo para navegar: no ofrece crear nada. */
  canEdit: boolean;
  collapsed: boolean;
  onToggle: () => void;
  domains: Domain[];
}

export function ConceptIndex({ activeSlug, canEdit, collapsed, onToggle, domains, knowledgeSpace }: Props) {
  const { locale } = useI18n();
  const copy = INDEX_COPY[locale];
  const [concepts, setConcepts] = useState<ConceptSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");

  useEffect(() => {
    if (collapsed) return;
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && window.matchMedia("(max-width: 900px)").matches) onToggle();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [collapsed, onToggle]);

  const closeMobileIndex = (): void => {
    if (!collapsed && window.matchMedia("(max-width: 900px)").matches) onToggle();
  };

  useEffect(() => {
    let cancelled = false;
    setError(null);
    // Se piden todos una vez y se filtra en cliente: son decenas, no miles, y
    // asi el buscador responde sin ir y volver por cada tecla.
    api
      .concepts({ status: "all", usedByDomain: area || undefined, knowledgeSpace })
      .then((result) => {
        if (!cancelled) setConcepts(result.items);
      })
      // El fallo se dice, no se disimula: un indice vacio y un indice que no se
      // pudo cargar se ven igual, y solo uno de los dos significa que no hay
      // conceptos.
      .catch((cause: unknown) => {
        if (cancelled) return;
        setConcepts([]);
        setError(describeError(cause));
      });
    return () => {
      cancelled = true;
    };
    // Sin dependencias: el catalogo es uno solo y no cambia al navegar. Antes se
    // recargaba al cambiar de dominio porque cada uno tenia el suyo.
  }, [area, knowledgeSpace]);

  useEffect(() => {
    if (locale !== "en") return;
    const timer = window.setInterval(() => {
      api.concepts({ status: "all", usedByDomain: area || undefined, knowledgeSpace })
        .then((result) => setConcepts(result.items)).catch(() => { /* conserva el índice actual */ });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [area, locale, knowledgeSpace]);

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matching = concepts.filter((concept) => {
      if (needle === "") return true;
      return (
        concept.name.toLowerCase().includes(needle) ||
        concept.slug.includes(needle) ||
        concept.aliases.some((alias) => alias.toLowerCase().includes(needle))
      );
    });

    const byKind = new Map<string, ConceptSummary[]>();
    for (const concept of matching) {
      const label = concept.kind === null ? copy.unclassified : locale === "en" ? (ENGLISH_KINDS[concept.kind.code] ?? concept.kind.label) : concept.kind.label;
      byKind.set(label, [...(byKind.get(label) ?? []), concept]);
    }

    return [...byKind.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [concepts, query, locale, copy.unclassified]);

  return (
    <nav className={`sidebar${collapsed ? " is-collapsed" : ""}`} aria-label={copy.nav}>
      <button
        type="button"
        className="sidebar-toggle"
        aria-expanded={!collapsed}
        aria-controls="concept-index-content"
        onClick={onToggle}
        title={collapsed ? copy.show : copy.hide}
      >
        <span aria-hidden="true">{collapsed ? "»" : "«"}</span>
        <span className="sidebar-toggle-label">{copy.index}</span>
      </button>

      <div id="concept-index-content" className="sidebar-content" hidden={collapsed}>
        {canEdit && (
        <div className="search">
          <a
            className="button is-primary is-block"
            href={hrefFor({ view: "propose", kind: "create_concept", slug: null })}
          >
            {copy.propose}
          </a>
        </div>
        )}

        <div className="search">
        <label className="sidebar-filter">
          <span>{copy.area}</span>
          <select value={area} onChange={(event) => setArea(event.target.value)}>
            <option value="">{copy.allAreas}</option>
            {domains.map((domain) => (
              <option key={domain.id} value={domain.code}>{localizeDomainName(domain, locale)}</option>
            ))}
          </select>
        </label>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={copy.search}
          aria-label={copy.searchLabel}
        />
        </div>

        {error !== null && (
        <p className="empty" style={{ padding: "0 1rem" }} role="alert">
          {copy.loadError} {error}
        </p>
        )}

        {error === null && groups.length === 0 && (
        <p className="empty" style={{ padding: "0 1rem" }}>
          {copy.empty}
        </p>
        )}

        {groups.map(([label, items]) => (
        <div className="kind-group" key={label}>
          <h2 className="kind-heading">
            <span>{label}</span>
            <span>{items.length}</span>
          </h2>
          {items.map((concept) => (
            <a
              key={concept.id}
              className={`concept-link${concept.status === "deprecated" ? " is-deprecated" : ""}`}
              href={hrefFor({ view: "article", slug: concept.slug })}
              aria-current={concept.slug === activeSlug ? "page" : undefined}
              onClick={closeMobileIndex}
            >
              {concept.name}
            </a>
          ))}
        </div>
        ))}
      </div>
    </nav>
  );
}
