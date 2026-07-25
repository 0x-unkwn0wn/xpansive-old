/**
 * Portada del dominio: que hay dentro y que ha pasado ultimamente.
 *
 * El log de eventos va en portada a proposito. Es lo que distingue este modelo
 * de una wiki: cada linea es un merge revisado, con quien lo propuso y de que
 * version a cual paso la entidad. Ensenarlo de entrada dice, sin explicarlo,
 * que el grafo es versionado y que nada entro sin pasar por revision.
 */
import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client.js";
import type { DomainGraph, GraphEventEntry } from "../api/types.js";
import { hrefFor } from "../router.js";

interface Props {
  domain: string;
}

interface Loaded {
  graph: DomainGraph;
  events: GraphEventEntry[];
}

const KIND_VERB: Record<string, string> = {
  create_concept: "creo",
  edit_concept: "edito",
  deprecate_concept: "depreco",
  create_relation: "conecto",
  edit_relation: "reclasifico",
  deprecate_relation: "desconecto",
};

export function OverviewView({ domain }: Props) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    Promise.all([api.graph(domain), api.events(domain, 20)])
      .then(([graph, events]) => {
        if (!cancelled) setData({ graph, events: events.items });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(
          cause instanceof ApiError
            ? cause.message
            : "No se pudo cargar el dominio. Comprueba que la API responde en :3001.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [domain]);

  if (error !== null) {
    return (
      <div className="notice is-error">
        <h2>El dominio no responde</h2>
        <p>{error}</p>
      </div>
    );
  }

  if (data === null) return <p className="loading">Cargando…</p>;

  const { graph, events } = data;
  const deprecated = graph.nodes.filter((n) => n.status === "deprecated").length;
  const types = new Set(graph.edges.map((e) => e.type)).size;

  return (
    <div className="overview">
      <h1>{graph.domain.name}</h1>
      <p className="overview-lede">
        Cada concepto existe una sola vez, las relaciones entre ellos son
        semanticas y tipadas, y nada entra sin propuesta, validacion automatica y
        revision de otra persona.
      </p>

      <div className="stats">
        <div className="stat">
          <span className="stat-value">{graph.nodes.length - deprecated}</span>
          <span className="stat-label">conceptos</span>
        </div>
        <div className="stat">
          <span className="stat-value">{graph.edges.length}</span>
          <span className="stat-label">relaciones</span>
        </div>
        <div className="stat">
          <span className="stat-value">{types}</span>
          <span className="stat-label">tipos usados</span>
        </div>
        <div className="stat">
          <span className="stat-value">{deprecated}</span>
          <span className="stat-label">deprecados</span>
        </div>
      </div>

      <section className="section">
        <h2 className="section-heading">Historia del grafo</h2>
        <ul className="events">
          {events.map((event) => (
            <li key={event.eventSeq}>
              <span className="event-seq">#{event.eventSeq}</span>
              <span>
                {KIND_VERB[event.proposalKind] ?? event.proposalKind}
                {event.conceptSlug !== null && (
                  <>
                    {" "}
                    <a href={hrefFor({ view: "article", domain, slug: event.conceptSlug })}>
                      {event.conceptSlug}
                    </a>
                  </>
                )}
                {event.relationLabel !== null && (
                  <span className="event-edge"> {event.relationLabel}</span>
                )}
              </span>
              <span className="event-author">{event.author}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
