/**
 * Las secciones DERIVADAS de una ficha: nada de esto lo escribio nadie.
 *
 * ## La regla que evita el panel de control
 *
 * Cinco bloques que ensenan los mismos nodos cinco veces no informan cinco veces.
 * Cada uno responde una pregunta distinta y solo aparece si tiene respuesta:
 *
 *   Antes de aprender esto   pedagogico y transitivo, ordenado por cercania
 *   Depende de               tecnico y directo, en arbol
 *   Continua con             progresion: lo que se apoya en esto
 *   Relacionado con          afinidad, aunque no se toquen
 *   Situacion                una tira de chips, no una tarjeta
 *
 * Cuando "antes" y "depende de" coinciden —pasa en cualquier concepto sin
 * profundidad, y son mayoria— **el servidor lo dice** (`sameAsDependencies`) y aqui
 * solo se pinta el primero. La decision no se replica en el cliente por el mismo
 * motivo que los permisos de una propuesta: dos copias de una regla acaban
 * discrepando.
 *
 * ## Compacto y desplegable
 *
 * Todo lo transitivo va en `<details>`. Abierto por defecto solo lo que casi siempre
 * es corto y siempre es util (prerrequisitos); lo demas cerrado, contando cuantos
 * elementos tiene en la propia etiqueta, para que desplegarlo sea una decision
 * informada y no una sorpresa.
 */
import type { ConceptInsight, DependencyNode, ReachedConcept } from "../api/types.js";
import { localizeDomainName } from "../domainLocalization.js";
import { useI18n, type Locale } from "../i18n.js";
import {
  affinityFactorLabel,
  foundationLabel,
  roleHint,
  roleLabel,
} from "../relationSemantics.js";
import { styleFor, type RelationStyleMap } from "../relationStyle.js";
import { hrefFor } from "../router.js";

const COPY = {
  es: {
    before: "Antes de aprender esto",
    beforeHint:
      "Derivado del grafo: lo que este concepto necesita, recorrido hacia los fundamentos. Lo mas cercano primero.",
    dependsOn: "Depende de",
    dependsOnHint:
      "Dependencias tecnicas directas, con su propio desglose. Responde que necesita para funcionar, no en que orden estudiarlo.",
    next: "Continua con",
    nextHint: "Conceptos que se apoyan en este. Es tambien la medida de su impacto.",
    related: "Relacionado con",
    relatedHint:
      "Afinidad estructural: puede no haber ninguna arista entre los dos. Ordenado por una puntuacion interna, sin porcentaje — ninguno de los factores respalda esa precision.",
    situation: "Situacion en el mapa",
    space: "Espacio",
    area: "Área principal",
    otherAreas: "tambien en",
    routes: (count: number) => `${count} ${count === 1 ? "ruta" : "rutas"}`,
    blocks: (count: number) => `${count} ${count === 1 ? "bloque" : "bloques"}`,
    dependents: (count: number) =>
      `${count} ${count === 1 ? "concepto se apoya" : "conceptos se apoyan"} en el`,
    rank: (position: number, total: number) => `influencia ${position} de ${total}`,
    level: "Nivel",
    andMore: (count: number) => `y ${count} mas`,
    derived: "Calculado desde el grafo",
    equivalentTo: "equivale a",
    step: "salto",
    steps: "saltos",
    via: "por",
  },
  en: {
    before: "Before learning this",
    beforeHint:
      "Derived from the graph: what this concept needs, walked towards the foundations. Nearest first.",
    dependsOn: "Depends on",
    dependsOnHint:
      "Direct technical dependencies, with their own breakdown. Answers what it needs to work, not in which order to study it.",
    next: "Continue with",
    nextHint: "Concepts that build on this one. It is also the measure of its impact.",
    related: "Related to",
    relatedHint:
      "Structural affinity: there may be no edge between the two. Ordered by an internal score, with no percentage — none of the factors would support that precision.",
    situation: "Position on the map",
    space: "Space",
    area: "Main area",
    otherAreas: "also in",
    routes: (count: number) => `${count} ${count === 1 ? "path" : "paths"}`,
    blocks: (count: number) => `${count} ${count === 1 ? "block" : "blocks"}`,
    dependents: (count: number) => `${count} ${count === 1 ? "concept builds" : "concepts build"} on it`,
    rank: (position: number, total: number) => `influence ${position} of ${total}`,
    level: "Level",
    andMore: (count: number) => `and ${count} more`,
    derived: "Computed from the graph",
    equivalentTo: "equivalent to",
    step: "hop",
    steps: "hops",
    via: "via",
  },
} as const;

function ConceptLink({ concept }: { concept: { slug: string; name: string; status: string } }) {
  return (
    <a
      className={`derived-link${concept.status === "deprecated" ? " is-deprecated" : ""}`}
      href={hrefFor({ view: "article", slug: concept.slug })}
    >
      {concept.name}
    </a>
  );
}

/**
 * Una lista derivada con su profundidad y el tipo por el que se llego.
 *
 * El "por que" no es decoracion: un prerrequisito sin decir de donde sale obliga al
 * lector a fiarse, y el sistema entero esta construido para no pedir eso.
 */
function ReachedList({
  items,
  styles,
  locale,
  total,
}: {
  items: readonly ReachedConcept[];
  styles: RelationStyleMap;
  locale: Locale;
  total: number;
}) {
  const copy = COPY[locale];
  const byDepth = new Map<number, ReachedConcept[]>();
  for (const item of items) byDepth.set(item.depth, [...(byDepth.get(item.depth) ?? []), item]);

  return (
    <>
      <ul className="derived-levels">
        {[...byDepth.entries()]
          .sort(([left], [right]) => left - right)
          .map(([depth, entries]) => (
            <li key={depth}>
              {/*
                El numero y la unidad se separan para poder componerlos distinto:
                el salto es la magnitud que la fase decidio sostener, y la unidad
                solo la nombra. El espacio entre los dos spans es necesario —
                mantiene "2 saltos" legible como una frase para un lector de
                pantalla— y no se ve, porque en un contenedor flex un nodo de
                texto en blanco no genera item.
              */}
              <span className="derived-depth">
                <span className="derived-depth-n">{depth}</span>{" "}
                <span className="derived-depth-unit">
                  {depth === 1 ? copy.step : copy.steps}
                </span>
              </span>
              <ul className="derived-items">
                {entries.map((item) => (
                  <li key={item.concept.id}>
                    <ConceptLink concept={item.concept} />
                    <span className="derived-via">
                      {copy.via}{" "}
                      {item.via.map((code) => styleFor(styles, code).label.toLocaleLowerCase(locale)).join(", ")}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
      </ul>
      {total > items.length && (
        <p className="derived-more">{copy.andMore(total - items.length)}</p>
      )}
    </>
  );
}

/** El arbol de dependencias. Cada concepto aparece una sola vez en todo el arbol. */
function DependencyTree({
  nodes,
  styles,
  locale,
}: {
  nodes: readonly DependencyNode[];
  styles: RelationStyleMap;
  locale: Locale;
}) {
  return (
    <ul className="dependency-tree">
      {nodes.map((node) => (
        <li key={node.concept.id}>
          <ConceptLink concept={node.concept} />
          <span className="derived-via">
            {styleFor(styles, node.via).label.toLocaleLowerCase(locale)}
          </span>
          {node.children.length > 0 && (
            <DependencyTree nodes={node.children} styles={styles} locale={locale} />
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Una tira de chips con donde esta el concepto y que papel juega.
 *
 * Es lo que sustituye a "de que dominio es": desde la 0014 no es de ninguno, asi que
 * se dice el ESPACIO (que si es suyo), el área que mas lo estudia y las demas al
 * lado. Nunca se inventa un padre unico, porque el modelo afirma lo contrario.
 *
 * La distancia al fundamento va en saltos y el papel estructural en palabras. Ni
 * una estrella ni un porcentaje: no hay definicion detras que los sostenga.
 */
export function ConceptSignals({ insight }: { insight: ConceptInsight }) {
  const { locale } = useI18n();
  const copy = COPY[locale];
  const { placement, foundation, structure } = insight;
  const foundationText = foundationLabel(foundation, locale);

  return (
    <div className="concept-signals" aria-label={copy.situation}>
      <span className="signal">
        <span className="signal-key">{copy.space}</span>
        <span className="signal-value">{placement.space.name}</span>
      </span>

      {placement.primaryDomain !== null && (
        <span className="signal">
          <span className="signal-key">{copy.area}</span>
          <span className="signal-value">
            <a href={hrefFor({ view: "routes", domain: placement.primaryDomain.code })}>
              {localizeDomainName(placement.primaryDomain, locale)}
            </a>
          </span>
          {placement.domains.length > 1 && (
            <span className="signal-extra">
              {copy.otherAreas}{" "}
              {placement.domains
                .slice(1)
                .map((domain) => localizeDomainName(domain, locale))
                .join(", ")}
            </span>
          )}
        </span>
      )}

      {placement.routeCount > 0 && (
        <span className="signal">
          <span className="signal-value">{copy.routes(placement.routeCount)}</span>
          <span className="signal-extra">{copy.blocks(placement.blockCount)}</span>
        </span>
      )}

      {foundationText !== null && (
        <span className="signal">
          <span className="signal-key">{copy.level}</span>
          <span className="signal-value">{foundationText}</span>
        </span>
      )}

      <span className="signal" title={roleHint(structure.role, locale)}>
        <span className={`signal-role is-${structure.role}`}>{roleLabel(structure.role, locale)}</span>
        {structure.dependentReach > 0 && (
          <span className="signal-extra">{copy.dependents(structure.dependentReach)}</span>
        )}
      </span>
    </div>
  );
}

/**
 * Las cuatro listas derivadas.
 *
 * Cada una desaparece si esta vacia. Una seccion con el titulo puesto y "no hay
 * datos" debajo ocupa el mismo sitio que una con contenido y no dice nada.
 */
export function ConceptDerived({
  insight,
  styles,
}: {
  insight: ConceptInsight;
  styles: RelationStyleMap;
}) {
  const { locale } = useI18n();
  const copy = COPY[locale];
  const { prerequisites, dependencies, dependents, related } = insight;

  const showDependencies =
    dependencies.tree.length > 0 && !prerequisites.sameAsDependencies;

  if (
    prerequisites.items.length === 0 &&
    !showDependencies &&
    dependents.items.length === 0 &&
    related.length === 0
  ) {
    return null;
  }

  return (
    <div className="derived-sections">
      {/*
        La procedencia se declara una vez para toda la columna. El texto existia
        desde el principio en `COPY` y no lo pintaba nadie: la unica pieza de la
        ficha que NO ha escrito una persona era tambien la unica que no lo decia.
      */}
      <p className="derived-provenance">{copy.derived}</p>

      {/*
        `data-flow` es la orientacion del bloque, y de ahi salen el tramo de eje y
        la forma del marcador. Va en el atributo y no en una clase porque no es un
        estilo que se elige: es la direccion en la que se recorrio el grafo.
      */}
      {prerequisites.items.length > 0 && (
        <details className="derived" data-flow="backward" open>
          <summary>
            <span className="derived-title">{copy.before}</span>
            <span className="derived-count">{prerequisites.total}</span>
          </summary>
          <p className="derived-hint">{copy.beforeHint}</p>
          <ReachedList
            items={prerequisites.items}
            styles={styles}
            locale={locale}
            total={prerequisites.total}
          />
        </details>
      )}

      {showDependencies && (
        <details className="derived" data-flow="backward">
          <summary>
            <span className="derived-title">{copy.dependsOn}</span>
            <span className="derived-count">{dependencies.directCount}</span>
          </summary>
          <p className="derived-hint">{copy.dependsOnHint}</p>
          <DependencyTree nodes={dependencies.tree} styles={styles} locale={locale} />
        </details>
      )}

      {dependents.items.length > 0 && (
        <details className="derived" data-flow="forward">
          <summary>
            <span className="derived-title">{copy.next}</span>
            <span className="derived-count">{dependents.total}</span>
          </summary>
          <p className="derived-hint">{copy.nextHint}</p>
          <ReachedList
            items={dependents.items}
            styles={styles}
            locale={locale}
            total={dependents.total}
          />
        </details>
      )}

      {/* Fuera del eje: la afinidad no tiene distancia que marcar. */}
      {related.length > 0 && (
        <details className="derived" data-flow="lateral">
          <summary>
            <span className="derived-title">{copy.related}</span>
            <span className="derived-count">{related.length}</span>
          </summary>
          <p className="derived-hint">{copy.relatedHint}</p>
          <ul className="derived-related">
            {related.map((item) => (
              <li key={item.concept.id}>
                <ConceptLink concept={item.concept} />
                <span className="derived-factors">
                  {item.factors
                    .slice(0, 2)
                    .map((factor) => affinityFactorLabel(factor.factor, locale))
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
