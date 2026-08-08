/**
 * Portada del catalogo: que hay y que ha pasado ultimamente.
 *
 * Ya no es la portada de un dominio. Lo que se cuenta aqui —cuantos conceptos,
 * cuantas aristas, que se ha fusionado— es del grafo entero, porque el grafo
 * entero es uno.
 *
 * El log de eventos va en portada a proposito. Es lo que distingue este modelo
 * de una wiki: cada linea es un merge revisado, con quien lo propuso y de que
 * version a cual paso la entidad. Ensenarlo de entrada dice, sin explicarlo,
 * que el grafo es versionado y que nada entro sin pasar por revision.
 */
import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import type { Domain, Graph, GraphEventEntry, RelationType } from "../api/types.js";
import { GraphHero } from "../components/GraphHero.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";

const HOME_COPY = {
  es: { eyebrow: "Ahora mismo en Xpansive: Computer Science", title: "Entiende cada disciplina como un sistema, no como una lista.", lede: "Xpansive es un mapa abierto y versionado del conocimiento. Cada espacio reúne conceptos, muestra cómo se relacionan y los organiza en rutas para aprender con contexto, desde los fundamentos hasta las áreas aplicadas.", exploreMap: "Explorar el mapa", startPath: "Empezar una ruta", modelLabel: "Cómo se organiza Xpansive", concepts: "Conceptos", conceptNote: "Una idea, una identidad y sus fuentes.", relationLine: "requieren · utilizan · forman parte de", relations: "Relaciones", relationNote: "El contexto que convierte fichas en conocimiento.", pathLine: "se ordenan y explican mediante", paths: "Rutas", pathNote: "Recorridos con un objetivo de aprendizaje.", how: "Cómo utilizarlo", ways: "Tres formas de entrar al conocimiento", consult: "Consulta un concepto", consultNote: "Busca en el índice lateral una tecnología o idea. Cada artículo ofrece una explicación estable, fuentes y conexiones con otros conceptos.", tourMap: "Recorre el mapa", tourMapNote: "Visualiza dependencias y afinidades, filtra por área y enfoca un nodo para comprender qué necesita y qué construye sobre él.", follow: "Sigue una ruta", followNote: "Elige un objetivo y avanza por bloques ordenados. Las rutas aportan narrativa sin duplicar los conceptos compartidos.", principles: "Principios de la plataforma", p1: "Un concepto, una identidad.", p1n: " TCP o autenticación existen una sola vez aunque aparezcan en muchas áreas.", p2: "Conexiones con significado.", p2n: " Las aristas explican si algo requiere, utiliza, implementa o forma parte de otra cosa.", p3: "Contenido revisable.", p3n: " Cada publicación conserva autoría, fuentes, versiones y la propuesta que produjo el cambio.", usedTypes: "tipos usados", deprecated: "deprecados", areas: "Explora por áreas", areasNote: "Las áreas agrupan rutas de aprendizaje; los conceptos siguen siendo compartidos.", exploreArea: "Explorar área →", graphHistory: "Historia del grafo", route: "ruta", routes: "rutas" },
  en: { eyebrow: "In Xpansive right now: Computer Science", title: "Understand each discipline as a system, not a list.", lede: "Xpansive is an open, versioned map of knowledge. Each space brings concepts together, shows how they relate, and organizes them into learning paths with context, from foundations to applied fields.", exploreMap: "Explore the map", startPath: "Start a learning path", modelLabel: "How Xpansive is organized", concepts: "Concepts", conceptNote: "One idea, one identity, and its sources.", relationLine: "require · use · are part of", relations: "Relationships", relationNote: "The context that turns separate pages into knowledge.", pathLine: "are organized and explained through", paths: "Learning paths", pathNote: "Guided journeys with a learning objective.", how: "How to use it", ways: "Three ways into the knowledge", consult: "Look up a concept", consultNote: "Find a technology or idea in the side index. Each article provides a stable explanation, sources, and connections to other concepts.", tourMap: "Explore the map", tourMapNote: "See dependencies and affinities, filter by area, and focus on a node to understand what it needs and what builds on it.", follow: "Follow a learning path", followNote: "Choose an objective and move through ordered blocks. Paths provide a narrative without duplicating shared concepts.", principles: "Platform principles", p1: "One concept, one identity.", p1n: " TCP or authentication exists only once, even when it appears in many areas.", p2: "Meaningful connections.", p2n: " Edges explain whether something requires, uses, implements, or forms part of something else.", p3: "Reviewable content.", p3n: " Every publication retains authorship, sources, versions, and the proposal that produced the change.", usedTypes: "relationship types", deprecated: "deprecated", areas: "Explore by area", areasNote: "Areas group learning paths; concepts remain shared.", exploreArea: "Explore area →", graphHistory: "Graph history", route: "path", routes: "paths" },
} as const;

interface Loaded {
  graph: Graph;
  events: GraphEventEntry[];
  /*
   * El catalogo de tipos lo pide la portada para dibujar el hero con los trazos
   * reales. Es publico y no depende de la sesion, asi que viaja en el mismo
   * Promise.all y no anade ni una espera al primer pintado.
   */
  relationTypes: RelationType[];
}

const KIND_VERB: Record<string, string> = {
  create_concept: "creó",
  edit_concept: "editó",
  deprecate_concept: "deprecó",
  create_relation: "conectó",
  edit_relation: "reclasificó",
  deprecate_relation: "desconectó",
};
const KIND_VERB_EN: Record<string, string> = { create_concept: "created", edit_concept: "edited", deprecate_concept: "deprecated", create_relation: "connected", edit_relation: "reclassified", deprecate_relation: "disconnected" };
const ENGLISH_DOMAINS: Record<string, [string, string]> = {
  algorithms: ["Algorithms and data structures", "Efficient information representation and systematic problem solving."], backend: ["Backend and web platforms", "Services, communication, and delivery of scalable web applications."], cloud: ["Cloud and infrastructure", "Computing, availability, and automation of distributed infrastructure."], "computer-systems": ["Computer architecture and systems", "Program execution from the processor to operating-system concurrency."], cs: ["Computer science", "Foundations of computing, programming, systems, and networks."], "data-ai": ["Data and artificial intelligence", "Analytics, machine learning, and data-driven AI systems that can be evaluated."], "data-platforms": ["Data platforms", "Analytics processing, streaming, governance, and knowledge retrieval for AI."], db: ["Databases", "Modeling, querying, storage, and consistency of structured data."], devops: ["DevOps", "Reliable software delivery, deployment, and operation through automation and observability."], distributed: ["Distributed systems", "Coordination, messaging, and resilience across connected processes and machines."], "human-computing": ["Interactive and physical computing", "User experience, graphics, games, embedded systems, and the Internet of Things."], "programming-languages": ["Languages and paradigms", "Type, memory, and execution models for expressing programs."], "responsible-tech": ["Responsible technology", "Privacy, accessibility, ethics, and sustainability throughout the technology lifecycle."], sec: ["Cybersecurity", "Protecting systems, networks, and applications through practical learning paths."], software: ["Software engineering", "Design, evolution, and verification of maintainable software systems."], "web-mobile": ["Web and mobile development", "Interfaces, client applications, and accessible cross-platform experiences."],
};

export function OverviewView({ canViewHistory, domains, knowledgeSpace }: { canViewHistory: boolean; domains: Domain[]; knowledgeSpace: string }) {
  const { locale } = useI18n(); const copy = HOME_COPY[locale];
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    Promise.all([
      api.graph(knowledgeSpace),
      canViewHistory ? api.events(20) : Promise.resolve({ items: [] }),
      api.relationTypes(),
    ])
      .then(([graph, events, relationTypes]) => {
        if (!cancelled) setData({ graph, events: events.items, relationTypes });
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [canViewHistory, knowledgeSpace]);

  if (error !== null) {
    return <ErrorNotice title={locale === "en" ? "The catalog is unavailable" : "El catálogo no responde"} cause={error} />;
  }

  if (data === null) return <p className="loading">{locale === "en" ? "Loading…" : "Cargando…"}</p>;

  const { graph, events, relationTypes } = data;
  const deprecated = graph.nodes.filter((node) => node.status === "deprecated").length;
  const types = new Set(graph.edges.map((edge) => edge.type)).size;

  return (
    <div className="overview">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow">{copy.eyebrow}</p>
          <h1 id="home-title">{copy.title}</h1>
          <p className="overview-lede">{copy.lede}</p>
          <div className="home-actions">
            <a className="home-action is-primary" href={hrefFor({ view: "map" })}>{copy.exploreMap}</a>
            <a className="home-action" href={hrefFor({ view: "routes", domain: domains[0]?.code ?? "cs" })}>{copy.startPath}</a>
          </div>
        </div>
        <GraphHero graph={graph} relationTypes={relationTypes} />
      </section>

      {/*
        El modelo sale del hero y baja a seccion propia: dentro competia con la
        figura del grafo, que cuenta lo mismo con datos de verdad. Y pierde los
        marcadores 01/02/03, porque el orden ya lo dice la cadena y repetirlo en
        un circulo era numerar por costumbre.
      */}
      <section className="home-model-section" aria-labelledby="model-title">
        <h2 className="home-section-title" id="model-title">{copy.modelLabel}</h2>
        <div className="home-model">
          <div className="home-model-step is-concept">
            <strong>{copy.concepts}</strong><small>{copy.conceptNote}</small>
          </div>
          <p className="home-model-relation">{copy.relationLine}</p>
          <div className="home-model-step">
            <strong>{copy.relations}</strong><small>{copy.relationNote}</small>
          </div>
          <p className="home-model-relation">{copy.pathLine}</p>
          <div className="home-model-step">
            <strong>{copy.paths}</strong><small>{copy.pathNote}</small>
          </div>
        </div>
      </section>

      <section className="home-introduction" aria-labelledby="how-title">
        <div className="home-section-heading">
          <p className="home-eyebrow">{copy.how}</p>
          <h2 id="how-title">{copy.ways}</h2>
        </div>
        {/*
          Sin 01/02/03. Consultar, recorrer y seguir no son tres pasos de un
          proceso: son tres puertas al mismo sitio, y numerarlas afirmaba un
          orden que no existe. Quien entra por el mapa no se ha saltado nada.
        */}
        <div className="home-guide-grid">
          <article className="home-guide-card">
            <h3>{copy.consult}</h3><p>{copy.consultNote}</p>
          </article>
          <article className="home-guide-card">
            <h3>{copy.tourMap}</h3><p>{copy.tourMapNote}</p>
          </article>
          <article className="home-guide-card">
            <h3>{copy.follow}</h3><p>{copy.followNote}</p>
          </article>
        </div>
      </section>

      <section className="home-principles" aria-label={copy.principles}>
        <p><strong>{copy.p1}</strong>{copy.p1n}</p><p><strong>{copy.p2}</strong>{copy.p2n}</p><p><strong>{copy.p3}</strong>{copy.p3n}</p>
      </section>

      <div className="stats">
        <div className="stat">
          <span className="stat-value">{graph.nodes.length - deprecated}</span>
          <span className="stat-label">{copy.concepts.toLowerCase()}</span>
        </div>
        <div className="stat">
          <span className="stat-value">{graph.edges.length}</span>
          <span className="stat-label">{copy.relations.toLowerCase()}</span>
        </div>
        <div className="stat">
          <span className="stat-value">{types}</span>
          <span className="stat-label">{copy.usedTypes}</span>
        </div>
        <div className="stat">
          <span className="stat-value">{deprecated}</span>
          <span className="stat-label">{copy.deprecated}</span>
        </div>
      </div>

      <section className="section catalog-areas" id="areas">
        <div className="section-heading-row">
          <div>
            <h2 className="section-heading">{copy.areas}</h2><p className="section-note">{copy.areasNote}</p>
          </div>
        </div>
        <div className="area-grid">
          {domains.map((domain) => (
            <a
              className="area-card"
              href={hrefFor({ view: "area", domain: domain.code })}
              key={domain.id}
            >
              <span className="area-card-code">{domain.code}</span>
              <strong>{locale === "en" ? (ENGLISH_DOMAINS[domain.code]?.[0] ?? domain.name) : domain.name}</strong>
              <span className="area-card-description">{locale === "en" ? (ENGLISH_DOMAINS[domain.code]?.[1] ?? domain.description) : domain.description}</span>
              <span className="area-card-metrics">
                {domain.publishedRouteCount} {domain.publishedRouteCount === 1 ? copy.route : copy.routes}
                <span aria-hidden="true"> · </span>
                {domain.conceptCount} {copy.concepts.toLowerCase()}
              </span>
              <span className="area-card-action">{copy.exploreArea}</span>
            </a>
          ))}
        </div>
      </section>

      {canViewHistory && <section className="section">
        <h2 className="section-heading">{copy.graphHistory}</h2>
        <ul className="events">
          {events.map((event) => (
            <li key={event.eventSeq}>
              <span className="event-seq">#{event.eventSeq}</span>
              <span>
                {(locale === "en" ? KIND_VERB_EN : KIND_VERB)[event.proposalKind] ?? event.proposalKind}
                {event.conceptSlug !== null && (
                  <>
                    {" "}
                    <a href={hrefFor({ view: "article", slug: event.conceptSlug })}>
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
      </section>}
    </div>
  );
}
