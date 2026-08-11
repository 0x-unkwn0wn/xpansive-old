/**
 * El trazo SVG de un tipo de relacion, solo el cable: sin enlace, sin verbo,
 * sin nombre del otro extremo. Es el mismo dibujo que usaba `Connection`
 * -color, patron de guiones, punta de flecha solo si el tipo es dirigido- y
 * ahora tambien lo usa el diff de una propuesta para pintar una relacion
 * propuesta con su trazo real en vez de en texto. Dos sitios que dibujan lo
 * mismo y una sola funcion que lo dibuja: separarla evita que acaben
 * discrepando, que es justo lo que el comentario de `Connection` ya advertia.
 */
import type { RelationStyle } from "../relationStyle.js";

interface Props {
  style: RelationStyle;
  /** Sentido del trazo. Solo importa si el tipo es dirigido: decide de que
      lado va la punta de flecha. Por defecto apunta hacia el otro extremo. */
  outgoing?: boolean;
  width?: number;
}

export function RelationWire({ style, outgoing = true, width = 40 }: Props) {
  const markerId = `wire-${style.code}-${outgoing ? "out" : "in"}-${width}`;

  return (
    <svg
      className="connection-wire"
      width={width}
      height="12"
      viewBox={`0 0 ${width} 12`}
      aria-hidden="true"
    >
      {style.directed && (
        <defs>
          <marker
            id={markerId}
            markerWidth="6"
            markerHeight="6"
            refX="5"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L6,3 L0,6 z" fill={style.color} />
          </marker>
        </defs>
      )}
      <line
        x1={outgoing ? 0 : width}
        y1="6"
        x2={outgoing ? width - 6 : 6}
        y2="6"
        stroke={style.color}
        strokeWidth={style.width}
        strokeDasharray={style.dashed ? "4 3" : undefined}
        markerEnd={style.directed ? `url(#${markerId})` : undefined}
      />
    </svg>
  );
}
