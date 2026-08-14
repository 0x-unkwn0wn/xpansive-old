/**
 * Mini-grafo contextual de una ficha: donde esta este concepto, no el catalogo.
 *
 * ## Que cambia respecto al mapa
 *
 * El mapa entero responde "como es el grafo"; esto responde "donde estoy". Son
 * preguntas distintas y por eso el enfoque es el contrario: **el concepto en el
 * centro, pocos vecinos y una perspectiva a la vez.** Lo que sobra se cuenta ("y 14
 * mas") y el mapa completo queda a un clic, ya enfocado en este concepto.
 *
 * ## Por que SVG y no Cytoscape
 *
 * La fase 6 movio Cytoscape a carga diferida porque era la mitad del peso inicial y
 * lo pagaba quien solo iba a leer un articulo. Meterlo en la ficha —la pagina que
 * mas se lee— desharia esa decision entera. Con ocho vecinos no hace falta un motor
 * de layout: los radios se colocan en un anillo y se dibujan en SVG plano.
 *
 * Lo que si se reutiliza es la GRAMATICA: color, guiones, grosor y punta salen de
 * `relationStyle`, los mismos que usan el mapa, la portada y cada conexion del
 * articulo. Quien aprende a leerlos en un sitio los reconoce aqui.
 */
import { useMemo } from "react";
import type { GraphPerspective, NeighborhoodView } from "../api/types.js";
import { GRAPH_PERSPECTIVES } from "../api/types.js";
import { useI18n } from "../i18n.js";
import { perspectiveLabel } from "../relationSemantics.js";
import { styleFor, type RelationStyleMap } from "../relationStyle.js";
import { hrefFor } from "../router.js";

const WIDTH = 640;
const HEIGHT = 380;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;
/* 110 y no 78 — mismo motivo que BADGE_HALF_W en GraphHero.tsx: Space Grotesk
   es mas ancha que la condensada que llevaba esta placa antes. */
const BADGE_HALF_W = 110;
const BADGE_HALF_H = 22;
const RADIUS_X = 232;
const RADIUS_Y = 132;

const COPY = {
  es: {
    title: "Explorar el mapa",
    hint: "El concepto y sus vecinos mas relevantes. Las líneas gruesas ordenan el conocimiento; las finas lo matizan.",
    openMap: "Abrir el mapa completo",
    perspective: "Perspectiva",
    hidden: (count: number) => `y ${count} ${count === 1 ? "vecino" : "vecinos"} mas en el mapa`,
    empty: "Este concepto todavía no tiene vecinos en esta perspectiva.",
    figure: (name: string, count: number) =>
      `Vecindad de ${name}: ${count} ${count === 1 ? "concepto" : "conceptos"} conectados.`,
  },
  en: {
    title: "Explore the map",
    hint: "The concept and its most relevant neighbours. Thick lines order the knowledge; thin ones qualify it.",
    openMap: "Open the full map",
    perspective: "Perspective",
    hidden: (count: number) => `and ${count} more ${count === 1 ? "neighbour" : "neighbours"} on the map`,
    empty: "This concept has no neighbours in this perspective yet.",
    figure: (name: string, count: number) =>
      `Neighbourhood of ${name}: ${count} connected ${count === 1 ? "concept" : "concepts"}.`,
  },
} as const;

interface Props {
  centerSlug: string;
  centerName: string;
  view: NeighborhoodView;
  styles: RelationStyleMap;
  perspective: GraphPerspective;
  onPerspectiveChange: (perspective: GraphPerspective) => void;
}

interface Placed {
  slug: string;
  name: string;
  x: number;
  y: number;
  /** La etiqueta va encima en la mitad superior: abajo se la comeria el trazo. */
  labelAbove: boolean;
  deprecated: boolean;
}

function short(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Reparte los vecinos en una elipse.
 *
 * Elipse y no circulo porque el lienzo es ancho: en un circulo los vecinos de
 * arriba y abajo quedan pegados a la placa central. Y se empieza en -90 grados para
 * que con un solo vecino quede encima del concepto y no a un lado, que se lee peor.
 */
function placeNeighbours(nodes: NeighborhoodView["nodes"]): Placed[] {
  const neighbours = nodes.filter((node) => node.hop > 0);
  return neighbours.map((node, index) => {
    const angle = (index / Math.max(1, neighbours.length)) * Math.PI * 2 - Math.PI / 2;
    const x = CX + Math.cos(angle) * RADIUS_X;
    const y = CY + Math.sin(angle) * RADIUS_Y;
    return {
      slug: node.slug,
      name: node.name,
      x,
      y,
      labelAbove: y < CY,
      deprecated: node.status === "deprecated",
    };
  });
}

/** Punto donde el trazo sale de la placa central, para no cruzarla por debajo. */
function badgeExit(x: number, y: number): { x: number; y: number } {
  const dx = x - CX;
  const dy = y - CY;
  const t = Math.min(
    BADGE_HALF_W / (Math.abs(dx) || 1e-6),
    BADGE_HALF_H / (Math.abs(dy) || 1e-6),
  );
  const length = Math.hypot(dx, dy) || 1;
  return { x: CX + dx * t + (dx / length) * 8, y: CY + dy * t + (dy / length) * 8 };
}

export function ConceptNeighborhood({
  centerSlug,
  centerName,
  view,
  styles,
  perspective,
  onPerspectiveChange,
}: Props) {
  const { locale } = useI18n();
  const copy = COPY[locale];
  const placed = useMemo(() => placeNeighbours(view.nodes), [view.nodes]);
  const positions = useMemo(
    () => new Map(placed.map((node) => [node.slug, node])),
    [placed],
  );

  return (
    <div className="mini-graph">
      <div className="mini-graph-controls" role="group" aria-label={copy.perspective}>
        {GRAPH_PERSPECTIVES.map((option) => (
          <button
            key={option}
            type="button"
            className="mini-graph-perspective"
            aria-pressed={option === perspective}
            onClick={() => onPerspectiveChange(option)}
          >
            {perspectiveLabel(option, locale)}
          </button>
        ))}
      </div>

      {placed.length === 0 ? (
        <p className="empty">{copy.empty}</p>
      ) : (
        <svg
          className="mini-graph-canvas"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={copy.figure(centerName, placed.length)}
        >
          <defs>
            {[...new Set(view.edges.map((edge) => edge.type))].map((code) => {
              const style = styleFor(styles, code);
              if (!style.directed) return null;
              return (
                <marker
                  key={code}
                  id={`mini-arrow-${code}`}
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0 L7,3.5 L0,7 z" fill={style.color} />
                </marker>
              );
            })}
          </defs>

          {view.edges.map((edge) => {
            const style = styleFor(styles, edge.type);
            const fromCenter = edge.sourceSlug === centerSlug;
            const toCenter = edge.targetSlug === centerSlug;
            const other = positions.get(fromCenter ? edge.targetSlug : edge.sourceSlug);
            // Aristas entre dos vecinos: se dibujan tambien, porque omitirlas
            // mentiria sobre la forma del vecindario.
            if (!fromCenter && !toCenter) {
              const source = positions.get(edge.sourceSlug);
              const target = positions.get(edge.targetSlug);
              if (source === undefined || target === undefined) return null;
              return (
                <line
                  key={edge.id}
                  className="mini-graph-edge is-peer"
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={style.color}
                  strokeWidth={style.width}
                  strokeDasharray={style.dashed ? "5 4" : undefined}
                />
              );
            }
            if (other === undefined) return null;
            const exit = badgeExit(other.x, other.y);
            const [x1, y1, x2, y2] = fromCenter
              ? [exit.x, exit.y, other.x, other.y]
              : [other.x, other.y, exit.x, exit.y];
            return (
              <line
                key={edge.id}
                className={`mini-graph-edge is-${edge.emphasis}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={style.color}
                strokeWidth={edge.emphasis === "primary" ? style.width * 2 : style.width}
                strokeDasharray={style.dashed ? "6 4" : undefined}
                markerEnd={style.directed ? `url(#mini-arrow-${edge.type})` : undefined}
              >
                <title>{`${edge.sourceSlug} · ${style.label} · ${edge.targetSlug}`}</title>
              </line>
            );
          })}

          {placed.map((node) => (
            <a
              key={node.slug}
              className={`mini-graph-node${node.deprecated ? " is-deprecated" : ""}`}
              href={hrefFor({ view: "article", slug: node.slug })}
            >
              <title>{node.name}</title>
              <circle cx={node.x} cy={node.y} r="5" />
              {/* Un punto de 5px no es un area pulsable: el rectangulo
                  transparente le da el tamano tactil que la figura no tiene. */}
              <rect
                className="mini-graph-hit"
                x={node.x - 70}
                y={node.labelAbove ? node.y - 32 : node.y - 12}
                width="140"
                height="44"
                rx="4"
              />
              <text
                x={node.x}
                y={node.labelAbove ? node.y - 14 : node.y + 22}
                textAnchor="middle"
              >
                {short(node.name, 20)}
              </text>
            </a>
          ))}

          <a className="mini-graph-center" href={hrefFor({ view: "article", slug: centerSlug })}>
            <title>{centerName}</title>
            <rect
              x={CX - BADGE_HALF_W}
              y={CY - BADGE_HALF_H}
              width={BADGE_HALF_W * 2}
              height={BADGE_HALF_H * 2}
              rx="4"
            />
            <text x={CX} y={CY + 5} textAnchor="middle">
              {short(centerName, 22)}
            </text>
          </a>
        </svg>
      )}

      <p className="mini-graph-footer">
        <span className="mini-graph-hint">{copy.hint}</span>
        {view.hiddenNeighbors > 0 && (
          <span className="mini-graph-hidden">{copy.hidden(view.hiddenNeighbors)}</span>
        )}
        {/*
          El grafo completo se abre ENFOCADO en este concepto, no en el centro del
          catalogo: llegar al mapa y tener que buscar tu nodo entre doscientos es
          exactamente lo que este componente existe para evitar.
        */}
        <a
          className="mini-graph-open"
          href={hrefFor({ view: "map", focus: centerSlug, perspective })}
        >
          {copy.openMap} →
        </a>
      </p>
    </div>
  );
}
