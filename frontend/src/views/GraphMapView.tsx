/**
 * Vista mapa: el grafo publicado del dominio, navegable.
 *
 * Se usa Cytoscape.js y no react-flow porque el problema aqui es el LAYOUT:
 * nadie va a colocar 22 nodos a mano, y Cytoscape trae algoritmos de disposicion
 * (cose, dirigido por fuerzas) de serie. react-flow es excelente cuando las
 * posiciones las pone el usuario o las calcula tu codigo, pero para un grafo
 * generado habria que anadir dagre o elkjs igualmente, y acabariamos con dos
 * dependencias en vez de una.
 *
 * Las aristas usan el MISMO lenguaje visual que el articulo: color por tipo,
 * guiones si admite ciclos, grosor si es one-to-one, punta solo si es dirigida.
 * La leyenda no es decorativa: filtra.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape from "cytoscape";
import type { Core, ElementDefinition } from "cytoscape";
import { api, ApiError } from "../api/client.js";
import type { DomainGraph } from "../api/types.js";
import { navigate } from "../router.js";
import { describePolicy, styleFor, type RelationStyleMap } from "../relationStyle.js";

interface Props {
  domain: string;
  styles: RelationStyleMap;
}

/** Colores de los estados, en linea con :root de styles.css. */
const NODE_FILL = "#16223a";
const NODE_BORDER_PUBLISHED = "#4fc3e8";
const NODE_BORDER_DEPRECATED = "#f0705a";
const NODE_TEXT = "#dde5f2";

export function GraphMapView({ domain, styles }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const [graph, setGraph] = useState<DomainGraph | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    setGraph(null);
    setError(null);

    api
      .graph(domain)
      .then((data) => {
        if (!cancelled) setGraph(data);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(
          cause instanceof ApiError
            ? cause.message
            : "No se pudo cargar el grafo. Comprueba que la API responde.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [domain]);

  const typesInGraph = useMemo(() => {
    if (graph === null) return [];
    const counts = new Map<string, number>();
    for (const edge of graph.edges) {
      counts.set(edge.type, (counts.get(edge.type) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([code, count]) => ({ style: styleFor(styles, code), count }))
      .sort((a, b) => a.style.code.localeCompare(b.style.code));
  }, [graph, styles]);

  // Monta Cytoscape una vez que hay datos. Se recrea al cambiar de dominio
  // porque el grafo entero es otro.
  useEffect(() => {
    if (graph === null || containerRef.current === null) return;
    const container = containerRef.current;

    const elements: ElementDefinition[] = [
      ...graph.nodes.map((node) => ({
        data: {
          id: node.slug,
          label: node.name,
          kind: node.kind ?? "",
          status: node.status,
          // El grado dimensiona el nodo: los conceptos mas conectados del
          // dominio se ven antes, que es informacion util del propio grafo.
          size: 26 + Math.min(node.degree, 8) * 4,
        },
      })),
      ...graph.edges.map((edge) => {
        const style = styleFor(styles, edge.type);
        return {
          data: {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: edge.type,
            color: style.color,
            width: style.width,
            lineStyle: style.dashed ? "dashed" : "solid",
            arrow: style.directed ? "triangle" : "none",
          },
        };
      }),
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: "node",
          style: {
            "background-color": NODE_FILL,
            "border-width": 1.5,
            "border-color": NODE_BORDER_PUBLISHED,
            width: "data(size)",
            height: "data(size)",
            label: "data(label)",
            color: NODE_TEXT,
            "font-family": "ui-monospace, Consolas, monospace",
            "font-size": 10,
            "text-valign": "bottom",
            "text-margin-y": 5,
            // Sin recorte, los nombres largos se pisan entre si y el mapa deja
            // de leerse justo donde mas denso esta.
            "text-wrap": "ellipsis",
            "text-max-width": "88px",
            "text-outline-color": "#0b1220",
            "text-outline-width": 3,
          },
        },
        {
          selector: 'node[status = "deprecated"]',
          style: { "border-color": NODE_BORDER_DEPRECATED, "border-style": "dashed" },
        },
        {
          selector: "edge",
          style: {
            width: "data(width)",
            "line-color": "data(color)",
            "target-arrow-color": "data(color)",
            "target-arrow-shape": "triangle",
            "arrow-scale": 0.9,
            "curve-style": "bezier",
            opacity: 0.75,
          },
        },
        // `line-style` y `target-arrow-shape` son enums en el tipado de
        // Cytoscape y no admiten mapper data(); se resuelven por selector.
        {
          selector: 'edge[lineStyle = "dashed"]',
          style: { "line-style": "dashed" },
        },
        {
          selector: 'edge[arrow = "none"]',
          style: { "target-arrow-shape": "none" },
        },
        {
          selector: "node:selected",
          style: { "border-width": 3, "border-color": "#f2a03d" },
        },
        {
          // Al pasar por encima de un nodo, sus aristas se destacan.
          selector: ".highlighted",
          style: { opacity: 1, width: 3 },
        },
        {
          selector: ".dimmed",
          style: { opacity: 0.12 },
        },
      ],
      layout: {
        name: "cose",
        animate: false,
        // Separacion generosa: con 22 nodos y 30 aristas lo que sobra es
        // espacio, y lo que escasea es poder leer las etiquetas.
        nodeRepulsion: () => 32000,
        idealEdgeLength: () => 150,
        nodeOverlap: 24,
        componentSpacing: 120,
        padding: 56,
        randomize: false,
        // Sin esto, cose reparte los nodos en una caja cuadrada y al encuadrar
        // sobra la mitad del ancho. Darle la forma real del lienzo hace que el
        // grafo se extienda a lo ancho, que es donde hay sitio.
        boundingBox: {
          x1: 0,
          y1: 0,
          w: Math.max(container.clientWidth, 600),
          h: Math.max(container.clientHeight, 400),
        },
      },
      wheelSensitivity: 0.2,
    });

    cy.on("tap", "node", (event) => {
      navigate({ view: "article", domain, slug: event.target.id() as string });
    });

    cy.on("mouseover", "node", (event) => {
      const node = event.target;
      cy.elements().addClass("dimmed");
      node.removeClass("dimmed");
      node.neighborhood().removeClass("dimmed");
      node.connectedEdges().addClass("highlighted");
    });

    cy.on("mouseout", "node", () => {
      cy.elements().removeClass("dimmed highlighted");
    });

    // El contenedor no tiene su tamano definitivo dentro del grid cuando arranca
    // el layout, asi que hay que reencuadrar despues. Y el layout `cose` es
    // asincrono aunque no anime: reencuadrar antes de `layoutstop` ajusta a unas
    // posiciones que todavia no son las finales y deja el grafo fuera de vista.
    let laidOut = false;
    const refit = (): void => {
      if (!laidOut) return;
      cy.resize();
      cy.fit(undefined, 48);
    };

    cy.one("layoutstop", () => {
      laidOut = true;
      refit();
    });

    const observer = new ResizeObserver(refit);
    observer.observe(container);

    cyRef.current = cy;
    return () => {
      observer.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, [graph, styles, domain]);

  // Filtrado por tipo desde la leyenda. Se aplica sobre la instancia ya montada
  // en vez de recrearla, para no perder el layout ni el zoom del usuario.
  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;

    cy.batch(() => {
      cy.edges().forEach((edge) => {
        const type = edge.data("type") as string;
        edge.style("display", hidden.has(type) ? "none" : "element");
      });
    });
  }, [hidden, graph]);

  function toggleType(code: string): void {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  if (error !== null) {
    return (
      <div className="notice is-error">
        <h2>No se pudo dibujar el mapa</h2>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="map">
      <div className="map-canvas">
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
        {graph === null ? (
          <p className="loading">Calculando disposicion…</p>
        ) : (
          <p className="map-hint">
            Clic en un nodo para abrir su articulo · rueda para acercar
          </p>
        )}
      </div>

      <aside className="map-legend">
        <div className="legend-group">
          <h2 className="legend-title">Tipos de relacion</h2>
          {typesInGraph.map(({ style, count }) => (
            <button
              key={style.code}
              type="button"
              className="legend-item"
              aria-pressed={!hidden.has(style.code)}
              onClick={() => toggleType(style.code)}
              title={describePolicy(style)}
            >
              <svg width="44" height="12" viewBox="0 0 44 12" aria-hidden="true">
                {style.directed && (
                  <defs>
                    <marker
                      id={`legend-arrow-${style.code}`}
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
                  x1="0"
                  y1="6"
                  x2="38"
                  y2="6"
                  stroke={style.color}
                  strokeWidth={style.width}
                  strokeDasharray={style.dashed ? "4 3" : undefined}
                  markerEnd={
                    style.directed ? `url(#legend-arrow-${style.code})` : undefined
                  }
                />
              </svg>
              <span>
                <span className="legend-name">{style.label}</span>
                <span className="legend-policy">
                  {style.code} · {count} · {describePolicy(style)}
                </span>
              </span>
            </button>
          ))}
        </div>

        {graph !== null && (
          <div className="legend-group">
            <h2 className="legend-title">Nodos</h2>
            <p className="legend-policy">
              El tamano es el grado: cuantas aristas vigentes tocan el concepto.
              Borde a trazos rojo = concepto deprecado.
            </p>
            <p className="legend-count" style={{ marginTop: "0.75rem" }}>
              {graph.nodes.length} conceptos · {graph.edges.length} aristas
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
