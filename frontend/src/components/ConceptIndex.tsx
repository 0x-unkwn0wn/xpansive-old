/**
 * Indice lateral de conceptos, agrupado por clasificacion.
 *
 * Se agrupa por `concept_kind` porque es la unica taxonomia que el modelo
 * declara, y ordenar 21 conceptos alfabeticamente sin mas no ayuda a nadie a
 * orientarse. El buscador usa el mismo filtro `q` de la API, que ya mira nombre,
 * slug y alias.
 */
import { useEffect, useMemo, useState } from "react";
import { api, describeError } from "../api/client.js";
import type { ConceptSummary } from "../api/types.js";
import { hrefFor } from "../router.js";

interface Props {
  domain: string;
  activeSlug: string | null;
}

export function ConceptIndex({ domain, activeSlug }: Props) {
  const [concepts, setConcepts] = useState<ConceptSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError(null);
    // Se piden todos una vez y se filtra en cliente: son decenas, no miles, y
    // asi el buscador responde sin ir y volver por cada tecla.
    api
      .concepts(domain, { status: "all" })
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
  }, [domain]);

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
      const label = concept.kind?.label ?? "Sin clasificar";
      byKind.set(label, [...(byKind.get(label) ?? []), concept]);
    }

    return [...byKind.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [concepts, query]);

  return (
    <nav className="sidebar" aria-label="Indice de conceptos">
      <div className="search">
        <a
          className="button is-primary is-block"
          href={hrefFor({ view: "propose", domain, kind: "create_concept", slug: null })}
        >
          Proponer un concepto
        </a>
      </div>

      <div className="search">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar nombre, slug o alias"
          aria-label="Buscar conceptos"
        />
      </div>

      {error !== null && (
        <p className="empty" style={{ padding: "0 1rem" }} role="alert">
          No se pudo cargar el indice. {error}
        </p>
      )}

      {error === null && groups.length === 0 && (
        <p className="empty" style={{ padding: "0 1rem" }}>
          Ningun concepto coincide.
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
              href={hrefFor({ view: "article", domain, slug: concept.slug })}
              aria-current={concept.slug === activeSlug ? "page" : undefined}
            >
              {concept.name}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}
