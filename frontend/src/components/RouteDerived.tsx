/**
 * Lo que el grafo dice ALREDEDOR de una ruta.
 *
 * ## La frontera, que no se mueve
 *
 * Una ruta es editorial: que bloques tiene, en que orden y con que introduccion lo
 * decide una persona y pasa por propuesta, validacion y revision (fase 11). Nada de
 * este componente reordena la ruta, le anade conceptos ni sugiere quitar ninguno.
 * Lo que hace es responder cuatro preguntas que la ruta no puede contestar sola,
 * porque las respuestas estan fuera de ella:
 *
 *   Lo que da por sabido   dependencias de sus conceptos que no abre en ningun bloque
 *   Continua en            lo que se apoya en lo que ensena y queda fuera
 *   Nucleo                 los conceptos mas conectados DENTRO de la ruta
 *   Rutas vecinas          otras rutas editoriales que comparten conceptos
 *
 * Va debajo de los bloques y rotulado como derivado, para que no se confunda con la
 * voz de quien escribio la ruta.
 */
import type { RouteInsight } from "../api/types.js";
import { localizeDomainName } from "../domainLocalization.js";
import { useI18n } from "../i18n.js";
import { roleLabel } from "../relationSemantics.js";
import { hrefFor } from "../router.js";

const COPY = {
  es: {
    title: "Alrededor de esta ruta",
    note: "Calculado desde el grafo, no escrito por nadie. Complementa la ruta; no la sustituye.",
    core: "Nucleo de la ruta",
    coreHint: "Los conceptos con mas conexiones dentro de la propia ruta.",
    missing: "Lo que da por sabido",
    missingHint: "Dependencias de sus conceptos que esta ruta no abre en ningun bloque.",
    next: "Continua en",
    nextHint: "Conceptos que se apoyan en lo que ensena y quedan fuera del recorrido.",
    relatedRoutes: "Rutas que comparten conceptos",
    relatedHint: "Rutas editoriales, no caminos derivados: las escribio alguien.",
    coverage: "Cobertura",
    coverageText: (insight: RouteInsight) =>
      `${insight.coverage.concepts} de ${insight.coverage.catalogConcepts} conceptos del catálogo` +
      ` · ${insight.coverage.internalEdges} relaciones internas` +
      ` · ${insight.coverage.outboundEdges} hacia fuera` +
      (insight.coverage.foundations > 0 ? ` · ${insight.coverage.foundations} fundamentos` : ""),
    neededBy: "lo necesitan",
    buildsOn: "se apoya en",
    shared: (count: number) => `${count} ${count === 1 ? "concepto" : "conceptos"} en comun`,
    blocks: "bloques",
    draft: "borrador",
  },
  en: {
    title: "Around this path",
    note: "Computed from the graph, not written by anyone. It complements the path; it does not replace it.",
    core: "Core of the path",
    coreHint: "The concepts with the most connections inside the path itself.",
    missing: "What it assumes",
    missingHint: "Dependencies of its concepts that this path never opens in a block.",
    next: "Continues in",
    nextHint: "Concepts that build on what it teaches and fall outside the journey.",
    relatedRoutes: "Paths sharing concepts",
    relatedHint: "Editorial paths, not derived routes: somebody wrote them.",
    coverage: "Coverage",
    coverageText: (insight: RouteInsight) =>
      `${insight.coverage.concepts} of ${insight.coverage.catalogConcepts} catalog concepts` +
      ` · ${insight.coverage.internalEdges} internal relationships` +
      ` · ${insight.coverage.outboundEdges} outbound` +
      (insight.coverage.foundations > 0 ? ` · ${insight.coverage.foundations} foundations` : ""),
    neededBy: "needed by",
    buildsOn: "builds on",
    shared: (count: number) => `${count} shared ${count === 1 ? "concept" : "concepts"}`,
    blocks: "blocks",
    draft: "draft",
  },
} as const;

export function RouteDerived({ insight }: { insight: RouteInsight }) {
  const { locale } = useI18n();
  const copy = COPY[locale];

  return (
    <section className="section route-derived">
      <h2 className="section-heading">{copy.title}</h2>
      <p className="section-note">{copy.note}</p>

      <p className="route-coverage">
        <span className="route-coverage-key">{copy.coverage}</span>
        {copy.coverageText(insight)}
      </p>

      <div className="derived-sections">
        {/*
          Misma gramatica de eje que la ficha (ver el bloque "El eje de saltos" en
          `styles.css`). El nucleo es el unico bloque `inward` del sistema: no
          apunta ni a los fundamentos ni a lo que sigue, porque mira DENTRO del
          propio recorrido, y por eso su marcador es un rombo y no una punta.
        */}
        {insight.coreConcepts.length > 0 && (
          <details className="derived" data-flow="inward" open>
            <summary>
              <span className="derived-title">{copy.core}</span>
              <span className="derived-count">{insight.coreConcepts.length}</span>
            </summary>
            <p className="derived-hint">{copy.coreHint}</p>
            <ul className="derived-related">
              {insight.coreConcepts.map((item) => (
                <li key={item.concept.id}>
                  <a className="derived-link" href={hrefFor({ view: "article", slug: item.concept.slug })}>
                    {item.concept.name}
                  </a>
                  <span className="derived-factors">
                    {roleLabel(item.role, locale)} · {copy.blocks} {item.blocks.join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {insight.missingPrerequisites.length > 0 && (
          <details className="derived" data-flow="backward">
            <summary>
              <span className="derived-title">{copy.missing}</span>
              <span className="derived-count">{insight.missingPrerequisites.length}</span>
            </summary>
            <p className="derived-hint">{copy.missingHint}</p>
            <ul className="derived-related">
              {insight.missingPrerequisites.map((item) => (
                <li key={item.concept.id}>
                  <a className="derived-link" href={hrefFor({ view: "article", slug: item.concept.slug })}>
                    {item.concept.name}
                  </a>
                  <span className="derived-factors">
                    {copy.neededBy}{" "}
                    {item.neededBy.map((owner) => owner.name).join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {insight.nextConcepts.length > 0 && (
          <details className="derived" data-flow="forward">
            <summary>
              <span className="derived-title">{copy.next}</span>
              <span className="derived-count">{insight.nextConcepts.length}</span>
            </summary>
            <p className="derived-hint">{copy.nextHint}</p>
            <ul className="derived-related">
              {insight.nextConcepts.map((item) => (
                <li key={item.concept.id}>
                  <a className="derived-link" href={hrefFor({ view: "article", slug: item.concept.slug })}>
                    {item.concept.name}
                  </a>
                  <span className="derived-factors">
                    {copy.buildsOn} {item.buildsOn.map((owner) => owner.name).join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {/* Otras rutas no estan a ninguna distancia de esta: fuera del eje. */}
        {insight.relatedRoutes.length > 0 && (
          <details className="derived" data-flow="lateral">
            <summary>
              <span className="derived-title">{copy.relatedRoutes}</span>
              <span className="derived-count">{insight.relatedRoutes.length}</span>
            </summary>
            <p className="derived-hint">{copy.relatedHint}</p>
            <ul className="derived-related">
              {insight.relatedRoutes.map((route) => (
                <li key={route.slug}>
                  <a
                    className="derived-link"
                    href={hrefFor({ view: "route", domain: route.domain.code, slug: route.slug })}
                  >
                    {route.title}
                  </a>
                  <span className="derived-factors">
                    {localizeDomainName(route.domain, locale)} · {copy.shared(route.sharedConcepts)}
                    {route.status === "draft" ? ` · ${copy.draft}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
