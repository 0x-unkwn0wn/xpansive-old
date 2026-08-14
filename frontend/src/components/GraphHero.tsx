/**
 * El hero de la portada: un fragmento REAL del grafo, no una ilustracion.
 *
 * Lo que habia aqui era papel cuadriculado y un rail numerado 01/02/03. Los dos
 * eran decoracion: el cuadriculado no afirmaba nada y los numeros repetian un
 * orden que la propia linea vertical ya dibujaba. Una portada que abre con eso
 * podria ser la de cualquier producto.
 *
 * Lo que abre ahora es la tesis del sistema, dibujada con sus propios datos: se
 * toma el concepto MAS CONECTADO del catalogo y se le pintan sus vecinos reales,
 * cada arista con el trazo de su tipo. Es la misma gramatica que usan la ficha y
 * el mapa (`relationStyle.ts`), asi que la portada no es un adorno previo al
 * producto: es la primera leccion de como se lee.
 *
 * Y es una figura viva. Cuando el grafo crece, la portada cambia sola, porque no
 * hay ningun concepto escrito aqui dentro. Sin eso volveria a ser una ilustracion,
 * solo que mas cara de mantener.
 *
 * No usa Cytoscape a proposito. La fase 6 lo movio a carga diferida porque era la
 * mitad del peso inicial, y traerlo de vuelta a la portada —la unica pagina que ve
 * todo el mundo— desharia justo esa decision. Cinco radios se colocan en posiciones
 * fijas y se dibujan en SVG plano: sin motor de layout no hay nada que cargar.
 */
import { useMemo } from "react";
import type { Graph, RelationType } from "../api/types.js";
import { hrefFor } from "../router.js";
import {
  buildRelationStyles,
  describePolicy,
  styleFor,
  type RelationStyle,
} from "../relationStyle.js";
import { useI18n } from "../i18n.js";

/*
 * Las cinco posiciones estan puestas a mano, no repartidas por angulo.
 *
 * Repartir 360 grados entre N vecinos es lo generico y aqui sale mal: las
 * etiquetas van centradas bajo su punto, asi que un vecino a las tres en punto
 * deja media palabra fuera del lienzo. Con cinco huecos fijos se garantiza que
 * cada etiqueta tenga sitio, que es la razon de que sean cinco y no seis.
 */
const CX = 300;
const CY = 200;
/*
 * 150 y no 96. Space Grotesk (`--display`) es una geometrica sin condensar, no
 * la condensada que llevaba esta placa antes: a igual presupuesto de
 * caracteres, el texto es mucho mas ancho. "Aprendizaje automatico" —22
 * caracteres, nada excepcional en el catalogo— se salia del rectangulo con el
 * ancho y el tamano de fuente anteriores. El valor sale de medir el ancho
 * real renderizado de nombres largos reales del catalogo contra
 * `.graph-hero-center text`, no de un tanteo visual.
 */
const BADGE_HALF_W = 150;
const BADGE_HALF_H = 27;
const SLOTS = [
  { x: 108, y: 68 },
  { x: 492, y: 68 },
  { x: 72, y: 262 },
  { x: 528, y: 262 },
  { x: 300, y: 372 },
] as const;

const COPY = {
  es: {
    caption: "El concepto más conectado del catálogo ahora mismo.",
    figureLabel: (name: string, count: number) =>
      `Fragmento del grafo: ${name}, con ${count} de sus conexiones publicadas.`,
    legendLabel: "Cómo se leen los trazos",
  },
  en: {
    caption: "The most connected concept in the catalog right now.",
    figureLabel: (name: string, count: number) =>
      `Graph fragment: ${name}, with ${count} of its published connections.`,
    legendLabel: "How to read the strokes",
  },
} as const;

interface Spoke {
  slug: string;
  name: string;
  style: RelationStyle;
  /** Sale del concepto central (true) o entra en el (false). */
  outgoing: boolean;
  dot: { x: number; y: number };
  line: { x1: number; y1: number; x2: number; y2: number };
  /*
   * La etiqueta va DEBAJO del punto salvo en los dos radios de arriba, donde va
   * encima. No es simetria: la linea llega a un radio superior desde abajo, asi
   * que una etiqueta debajo se la come el propio trazo. Debajo del punto solo
   * hay sitio libre cuando el centro queda por encima.
   */
  labelY: number;
  hitY: number;
}

interface Figure {
  center: { slug: string; name: string };
  spokes: Spoke[];
  legend: RelationStyle[];
}

/** Las etiquetas del SVG no parten ni recortan solas: se acortan aqui. */
function short(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Geometria de un radio. La linea no nace en el centro exacto sino en el borde
 * de la placa central, porque si naciera dentro se veria cruzarla por debajo.
 */
function geometry(slot: { x: number; y: number }) {
  const dx = slot.x - CX;
  const dy = slot.y - CY;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Interseccion del rayo con el rectangulo de la placa, mas un respiro de 8px.
  const t = Math.min(
    BADGE_HALF_W / (Math.abs(dx) || 1e-6),
    BADGE_HALF_H / (Math.abs(dy) || 1e-6),
  );
  return {
    badge: { x: CX + dx * t + ux * 8, y: CY + dy * t + uy * 8 },
    node: { x: slot.x - ux * 11, y: slot.y - uy * 11 },
  };
}

/**
 * Elige el centro y sus vecinos.
 *
 * Los vecinos se ordenan primero por TIPO NO VISTO y despues por grado. El orden
 * importa: la figura existe para ensenar el vocabulario de trazos, asi que cinco
 * aristas de cinco tipos distintos ensenan cinco veces mas que las cinco mas
 * conectadas, que suelen ser todas "requiere".
 */
function buildFigure(graph: Graph, types: readonly RelationType[]): Figure | null {
  const styles = buildRelationStyles(types);
  const live = graph.nodes.filter((node) => node.status !== "deprecated");
  if (live.length === 0) return null;

  const bySlug = new Map(live.map((node) => [node.slug, node]));
  const center = live.reduce((best, node) => (node.degree > best.degree ? node : best));

  const incident = graph.edges.filter(
    (edge) => edge.source === center.slug || edge.target === center.slug,
  );

  const seenTypes = new Set<string>();
  const seenNeighbours = new Set<string>();
  const candidates = incident
    .map((edge) => {
      const outgoing = edge.source === center.slug;
      const other = bySlug.get(outgoing ? edge.target : edge.source);
      return other === undefined ? null : { other, type: edge.type, outgoing };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.other.degree - a.other.degree);

  const chosen: typeof candidates = [];
  // Dos pasadas: la primera reserva un hueco por tipo distinto, la segunda
  // rellena lo que quede con los vecinos mas conectados.
  for (const pass of [0, 1]) {
    for (const entry of candidates) {
      if (chosen.length === SLOTS.length) break;
      if (seenNeighbours.has(entry.other.slug)) continue;
      if (pass === 0 && seenTypes.has(entry.type)) continue;
      seenTypes.add(entry.type);
      seenNeighbours.add(entry.other.slug);
      chosen.push(entry);
    }
  }
  if (chosen.length === 0) return null;

  const spokes = chosen.map((entry, index) => {
    const slot = SLOTS[index]!;
    const { badge, node } = geometry(slot);
    const style = styleFor(styles, entry.type);
    const labelAbove = slot.y < CY;
    return {
      slug: entry.other.slug,
      name: entry.other.name,
      style,
      outgoing: entry.outgoing,
      dot: { x: slot.x, y: slot.y },
      labelY: labelAbove ? slot.y - 18 : slot.y + 26,
      hitY: labelAbove ? slot.y - 34 : slot.y - 14,
      // La flecha siempre marca el destino real de la afirmacion, asi que una
      // arista entrante se dibuja del vecino hacia la placa y no al reves.
      line: entry.outgoing
        ? { x1: badge.x, y1: badge.y, x2: node.x, y2: node.y }
        : { x1: node.x, y1: node.y, x2: badge.x, y2: badge.y },
    };
  });

  const legend: RelationStyle[] = [];
  for (const spoke of spokes) {
    if (!legend.some((item) => item.code === spoke.style.code)) legend.push(spoke.style);
  }

  return { center: { slug: center.slug, name: center.name }, spokes, legend };
}

export function GraphHero({
  graph,
  relationTypes,
}: {
  graph: Graph;
  relationTypes: readonly RelationType[];
}) {
  const { locale } = useI18n();
  const copy = COPY[locale];
  const figure = useMemo(
    () => buildFigure(graph, relationTypes),
    [graph, relationTypes],
  );

  // Un catalogo recien sembrado puede no tener ni una arista. La portada se lee
  // igual sin la figura: es la prueba de la tesis, no el enunciado.
  if (figure === null) return null;

  return (
    <figure className="graph-hero">
      <svg
        className="graph-hero-canvas"
        viewBox="0 0 600 420"
        role="img"
        aria-label={copy.figureLabel(figure.center.name, figure.spokes.length)}
      >
        <defs>
          {figure.legend
            .filter((style) => style.directed)
            .map((style) => (
              <marker
                key={style.code}
                id={`hero-arrow-${style.code}`}
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <path d="M0,0 L7,3.5 L0,7 z" fill={style.color} />
              </marker>
            ))}
        </defs>

        {figure.spokes.map((spoke, index) => (
          <g
            className="graph-hero-spoke"
            key={spoke.slug}
            style={{ animationDelay: `${140 + index * 90}ms` }}
          >
            <line
              x1={spoke.line.x1}
              y1={spoke.line.y1}
              x2={spoke.line.x2}
              y2={spoke.line.y2}
              stroke={spoke.style.color}
              strokeWidth={spoke.style.width * 1.6}
              strokeDasharray={spoke.style.dashed ? "7 5" : undefined}
              markerEnd={
                spoke.style.directed ? `url(#hero-arrow-${spoke.style.code})` : undefined
              }
            />
            <a href={hrefFor({ view: "article", slug: spoke.slug })}>
              <title>{`${spoke.name} · ${spoke.style.label}`}</title>
              <circle
                className="graph-hero-dot"
                cx={spoke.dot.x}
                cy={spoke.dot.y}
                r="5.5"
                fill={spoke.style.color}
              />
              {/* El area de pulsacion no puede ser un punto de 5px: un rectangulo
                  transparente le da el tamano tactil que la figura no tiene. */}
              <rect
                className="graph-hero-hit"
                x={spoke.dot.x - 76}
                y={spoke.hitY}
                width="152"
                height="48"
                rx="4"
              />
              <text
                className="graph-hero-label"
                x={spoke.dot.x}
                y={spoke.labelY}
                textAnchor="middle"
              >
                {short(spoke.name, 18)}
              </text>
            </a>
          </g>
        ))}

        <a
          className="graph-hero-center"
          href={hrefFor({ view: "article", slug: figure.center.slug })}
        >
          <title>{figure.center.name}</title>
          <rect
            x={CX - BADGE_HALF_W}
            y={CY - BADGE_HALF_H}
            width={BADGE_HALF_W * 2}
            height={BADGE_HALF_H * 2}
            rx="4"
          />
          <text x={CX} y={CY + 6} textAnchor="middle">
            {short(figure.center.name, 24)}
          </text>
        </a>
      </svg>

      <figcaption className="graph-hero-caption">
        <span className="graph-hero-caption-text">{copy.caption}</span>
        <ul className="graph-hero-legend" aria-label={copy.legendLabel}>
          {figure.legend.map((style) => (
            <li key={style.code}>
              <span
                className="graph-hero-legend-swatch"
                style={{
                  borderTopColor: style.color,
                  borderTopWidth: `${Math.max(2, style.width * 1.4)}px`,
                  borderTopStyle: style.dashed ? "dashed" : "solid",
                }}
                aria-hidden="true"
              />
              <span className="graph-hero-legend-label">{style.label}</span>
              <span className="graph-hero-legend-policy">
                {describePolicy(style, locale)}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
