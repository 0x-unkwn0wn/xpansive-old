/**
 * Vista mapa: el grafo publicado, navegable.
 *
 * Es UNO. Hasta la 0014 habia un mapa por dominio, y las aristas que salian
 * traian el concepto del otro extremo como "nodo frontera", dibujado hueco para
 * decir que no era de la casa. Sin dominios en el conocimiento no hay frontera
 * que dibujar: todo lo que se ve es del mismo grafo.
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
import fcose from "cytoscape-fcose";
import type { Core, ElementDefinition } from "cytoscape";
import { api, ApiError, asApiError } from "../api/client.js";
import type { Domain, Graph } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { navigate } from "../router.js";
import { describePolicy, styleFor, type RelationStyleMap } from "../relationStyle.js";

interface Props {
  styles: RelationStyleMap;
  domains: Domain[];
}

/** Colores de los estados, en linea con :root de styles.css. */
const NODE_FILL = "#141b22";
const NODE_BORDER_PUBLISHED = "#58b7c4";
const NODE_BORDER_DEPRECATED = "#c96f68";
const NODE_TEXT = "#d7e0e3";
const DEFAULT_SEPARATION = 65;
cytoscape.use(fcose);

function forceLayout(separation: number) {
  return {
    name: "fcose" as const,
    quality: "proof" as const,
    animate: false,
    fit: false,
    nodeDimensionsIncludeLabels: true,
    nodeSeparation: 40 + separation,
    nodeRepulsion: 7000 + separation * 120,
    idealEdgeLength: 80 + separation * 1.6,
    edgeElasticity: 0.35,
    gravity: 0.16,
    gravityCompound: 0.7,
    gravityRange: 4.5,
    numIter: 3500,
    tile: true,
    tilingPaddingHorizontal: 30 + separation * 0.4,
    tilingPaddingVertical: 30 + separation * 0.4,
    // Un filtro de área suele producir varios componentes desconectados. Si no
    // se empaquetan, fCoSE puede dejar un nodo aislado a enorme distancia del
    // componente principal aunque el layout se haya recalculado correctamente.
    packComponents: true,
    padding: 56,
    randomize: true,
  };
}

/** Detecta comunidades por conectividad y las convierte en nodos compuestos. */
function applyTopologyClusters(cy: Core): void {
  const communities = cy.elements().markovClustering({
    inflateFactor: 2.1,
    expandFactor: 2,
    maxIterations: 40,
  }).filter((community) => community.length >= 3);

  communities.forEach((community, index) => {
    const parentId = `community-${index + 1}`;
    const names = community
      .sort((a, b) => Number(b.data("degree")) - Number(a.data("degree")))
      .slice(0, 2)
      .map((node) => node.data("label") as string);
    const parent = cy.add({
      group: "nodes",
      data: { id: parentId, label: names.join(" · "), isCluster: "yes" },
    });
    parent.unselectify();
    community.forEach((node) => { node.move({ parent: parentId }); });
  });
}

/**
 * COSE aproxima fuerzas, pero no promete una distancia mínima al terminar. En
 * hubs densos puede dejar círculos y etiquetas prácticamente encima. Esta fase
 * posterior resuelve de forma explícita las intersecciones de las cajas reales
 * de Cytoscape (incluida la etiqueta) y deja un pasillo entre ellas.
 */
function separateOverlaps(cy: Core, gap: number): void {
  const nodes = cy.nodes('[isCluster = "no"]').filter((node) => node.visible()).nodes();
  const halfGap = gap / 2;

  for (let iteration = 0; iteration < 160; iteration += 1) {
    let collisions = 0;
    const boxes = nodes.map((node) => ({
      node,
      box: node.boundingBox({ includeLabels: true, includeOverlays: false }),
    }));

    for (let left = 0; left < boxes.length; left += 1) {
      for (let right = left + 1; right < boxes.length; right += 1) {
        const a = boxes[left]!;
        const b = boxes[right]!;
        const overlapX = Math.min(a.box.x2 + halfGap, b.box.x2 + halfGap)
          - Math.max(a.box.x1 - halfGap, b.box.x1 - halfGap);
        const overlapY = Math.min(a.box.y2 + halfGap, b.box.y2 + halfGap)
          - Math.max(a.box.y1 - halfGap, b.box.y1 - halfGap);
        if (overlapX <= 0 || overlapY <= 0) continue;

        collisions += 1;
        const aPosition = a.node.position();
        const bPosition = b.node.position();
        if (overlapX < overlapY) {
          const direction = aPosition.x === bPosition.x
            ? (a.node.id() < b.node.id() ? -1 : 1)
            : Math.sign(aPosition.x - bPosition.x);
          const push = (overlapX + 2) / 2;
          a.node.position("x", aPosition.x + direction * push);
          b.node.position("x", bPosition.x - direction * push);
        } else {
          const direction = aPosition.y === bPosition.y
            ? (a.node.id() < b.node.id() ? -1 : 1)
            : Math.sign(aPosition.y - bPosition.y);
          const push = (overlapY + 2) / 2;
          a.node.position("y", aPosition.y + direction * push);
          b.node.position("y", bPosition.y - direction * push);
        }
      }
    }

    if (collisions === 0) break;
  }
}

/** Encuadra sin reducir el grafo por debajo de un tamaño legible. */
function fitReadable(cy: Core): void {
  const visible = cy.elements().filter((element) => element.visible());
  if (visible.length === 0) return;
  cy.fit(visible, 64);
  if (cy.zoom() < 0.82) {
    cy.zoom(0.82);
    cy.center(visible);
  }
}

/** Muestra todo el grafo real; excluye los padres compuestos del encuadre. */
function fitAll(cy: Core, padding = 48): void {
  const nodes = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
  if (nodes.length === 0) return;
  cy.fit(nodes, padding);
}

/** Centra el resultado del foco, sin dejar que un único nodo ocupe la pantalla. */
function fitFocus(cy: Core, slugs: ReadonlySet<string>): void {
  const nodes = cy.nodes('[isCluster = "no"]').filter(
    (node) => node.visible() && slugs.has(node.id()),
  );
  if (nodes.length === 0) return;
  cy.fit(nodes, 96);
  if (cy.zoom() > 1.6) {
    cy.zoom(1.6);
    cy.center(nodes);
  }
}

type LabelMode = "smart" | "all" | "none";

export function neighborhoodSlugs(graph: Graph, root: string, depth: number): ReadonlySet<string> {
  const adjacency = new Map<string, Set<string>>();
  for (const node of graph.nodes) adjacency.set(node.slug, new Set());
  for (const edge of graph.edges) {
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }
  const found = new Set([root]);
  let frontier = new Set([root]);
  for (let hop = 0; hop < depth; hop += 1) {
    const next = new Set<string>();
    for (const slug of frontier) for (const neighbor of adjacency.get(slug) ?? []) {
      if (!found.has(neighbor)) { found.add(neighbor); next.add(neighbor); }
    }
    frontier = next;
  }
  return found;
}

export function GraphMapView({ styles, domains }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [separation, setSeparation] = useState(DEFAULT_SEPARATION);
  const [labelMode, setLabelMode] = useState<LabelMode>("all");
  const [minimumDegree, setMinimumDegree] = useState(0);
  const [area, setArea] = useState("");
  const [areaSlugs, setAreaSlugs] = useState<ReadonlySet<string> | null>(null);
  const [search, setSearch] = useState("");
  const [focusSlug, setFocusSlug] = useState<string | null>(null);
  const [focusDepth, setFocusDepth] = useState(1);
  const separationRef = useRef(DEFAULT_SEPARATION);
  const hadAreaFilterRef = useRef(false);

  useEffect(() => { separationRef.current = separation; }, [separation]);

  useEffect(() => {
    let cancelled = false;
    if (area === "") {
      setAreaSlugs(null);
      return () => { cancelled = true; };
    }
    api.concepts({ status: "published", usedByDomain: area }).then((result) => {
      if (!cancelled) setAreaSlugs(new Set(result.items.map((concept) => concept.slug)));
    }).catch(() => {
      if (!cancelled) setAreaSlugs(new Set());
    });
    return () => { cancelled = true; };
  }, [area]);

  useEffect(() => {
    let cancelled = false;
    setGraph(null);
    setError(null);

    api
      .graph()
      .then((data) => {
        if (!cancelled) setGraph(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, []);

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

  // Monta Cytoscape una vez que hay datos.
  useEffect(() => {
    if (graph === null || containerRef.current === null) return;
    const container = containerRef.current;

    const elements: ElementDefinition[] = [
      ...graph.nodes.map((node) => ({
        data: {
          // El slug vuelve a bastar como identidad del nodo: es unico en todo el
          // catalogo, asi que Cytoscape no puede fundir dos conceptos en uno.
          id: node.slug,
          slug: node.slug,
          label: node.name,
          kind: node.kind ?? "",
          status: node.status,
          degree: node.degree,
          isCluster: "no",
          // El grado dimensiona el nodo: los conceptos mas conectados se ven
          // antes, que es informacion util del propio grafo.
          size: 16 + Math.min(node.degree, 8) * 2.25,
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
            label: "",
            color: NODE_TEXT,
            "font-family": "Inter, Segoe UI, sans-serif",
            "font-size": 14,
            "font-weight": 500,
            "text-valign": "bottom",
            "text-margin-y": 5,
            // Los nombres se muestran completos en varias lineas. El layout
            // incluye las etiquetas en las dimensiones de cada nodo para que
            // ganar legibilidad no las convierta en una pila de textos.
            "text-wrap": "wrap",
            "text-overflow-wrap": "anywhere",
            "text-max-width": "190px",
            "text-outline-color": "#080b0f",
            "text-outline-width": 4,
          },
        },
        {
          selector: 'node[status = "deprecated"]',
          style: { "border-color": NODE_BORDER_DEPRECATED, "border-style": "dashed" },
        },
        {
          selector: "node.label-visible, node.label-hovered",
          style: { label: "data(label)" },
        },
        {
          selector: 'node[isCluster = "yes"]',
          style: {
            shape: "roundrectangle",
            "background-opacity": 0,
            "border-width": 0,
            padding: "36px",
            label: "",
          },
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
          style: { "border-width": 3, "border-color": "#b49a62" },
        },
        {
          selector: ".focus-root",
          style: { "border-width": 4, "border-color": "#d5b66f", "background-color": "#1d2930" },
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
      layout: { name: "preset" },
      wheelSensitivity: 0.2,
    });

    applyTopologyClusters(cy);

    cy.on("tap", 'node[isCluster = "no"]', (event) => {
      navigate({ view: "article", slug: event.target.data("slug") as string });
    });

    cy.on("mouseover", 'node[isCluster = "no"]', (event) => {
      const node = event.target;
      node.addClass("label-hovered");
      // Los padres compuestos solo agrupan el layout. Atenuar uno atenua por
      // herencia visual a todos sus hijos, incluso al foco y sus vecinos.
      // Por eso el estado hover se aplica exclusivamente a entidades reales.
      cy.nodes('[isCluster = "no"]').addClass("dimmed");
      cy.edges().addClass("dimmed");
      node.removeClass("dimmed");
      node.neighborhood().filter('[isCluster = "no"], edge').removeClass("dimmed");
      node.connectedEdges().addClass("highlighted");
    });

    cy.on("mouseout", 'node[isCluster = "no"]', (event) => {
      cy.nodes('[isCluster = "no"]').removeClass("dimmed");
      cy.edges().removeClass("dimmed highlighted");
      const node = event.target;
      node.removeClass("label-hovered");
    });

    // El contenedor no tiene su tamano definitivo dentro del grid cuando arranca
    // el layout, asi que hay que reencuadrar despues. Y el layout `cose` es
    // asincrono aunque no anime: reencuadrar antes de `layoutstop` ajusta a unas
    // posiciones que todavia no son las finales y deja el grafo fuera de vista.
    let laidOut = false;
    const refit = (): void => {
      if (!laidOut) return;
      cy.resize();
      fitReadable(cy);
    };

    cy.one("layoutstop", () => {
      laidOut = true;
      separateOverlaps(cy, 16 + DEFAULT_SEPARATION * 0.5);
      cy.resize();
      fitReadable(cy);
    });

    const observer = new ResizeObserver(refit);
    observer.observe(container);

    cyRef.current = cy;
    cy.layout(forceLayout(DEFAULT_SEPARATION)).run();
    return () => {
      observer.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, [graph, styles]);
  const focusSlugs = useMemo(() => graph !== null && focusSlug !== null
    ? neighborhoodSlugs(graph, focusSlug, focusDepth) : null, [graph, focusSlug, focusDepth]);

  function chooseFocus(value: string): void {
    setSearch(value);
    if (graph === null) return;
    const normalized = value.trim().toLocaleLowerCase("es");
    const match = graph.nodes.find((node) => node.slug.toLocaleLowerCase("es") === normalized || node.name.toLocaleLowerCase("es") === normalized);
    if (match !== undefined) setFocusSlug(match.slug);
  }

  function clearFocus(): void { setSearch(""); setFocusSlug(null); }

  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.nodes('[isCluster = "no"]').forEach((node) => {
      const visible = labelMode === "all" || (labelMode === "smart" && Number(node.data("degree")) >= 4);
      node.toggleClass("label-visible", visible);
    });
    separateOverlaps(cy, 16 + separationRef.current * 0.5);
    fitReadable(cy);
  }, [labelMode, graph]);

  function redistribute(): void {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.one("layoutstop", () => {
      separateOverlaps(cy, 16 + separation * 0.5);
      // Redistribuir cambia posiciones, pero debe terminar con la misma vista
      // global que el control "Todo", no con el mínimo de zoom legible.
      fitAll(cy);
    });
    cy.layout(forceLayout(separation)).run();
  }

  function zoomBy(factor: number): void {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  }

  function showAll(): void {
    const cy = cyRef.current;
    if (cy !== null) fitAll(cy);
  }

  // Filtrado por tipo desde la leyenda. Se aplica sobre la instancia ya montada
  // en vez de recrearla, para no perder el layout ni el zoom del usuario.
  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;

    cy.batch(() => {
      cy.nodes().forEach((node) => {
        if (node.data("isCluster") === "yes") {
          node.style("display", "element");
          return;
        }
        const degree = node.data("degree") as number;
        const belongsToArea = areaSlugs === null || areaSlugs.has(node.id());
        const belongsToFocus = focusSlugs === null || focusSlugs.has(node.id());
        node.style("display", degree < minimumDegree || !belongsToArea || !belongsToFocus ? "none" : "element");
        node.toggleClass("focus-root", focusSlug === node.id());
      });
      cy.edges().forEach((edge) => {
        const type = edge.data("type") as string;
        const inFocus = focusSlugs === null || (focusSlugs.has(edge.source().id()) && focusSlugs.has(edge.target().id()));
        edge.style("display", hidden.has(type) || !inFocus ? "none" : "element");
      });
    });
  }, [hidden, minimumDegree, areaSlugs, focusSlugs, focusSlug, graph]);

  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;
    const visible = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
    if (visible.length === 0) return;
    separateOverlaps(cy, 16 + separationRef.current * 0.5);
    if (focusSlugs !== null) fitFocus(cy, focusSlugs);
    // Un área es también un conjunto de resultados: se centra completo con la
    // misma vista global que "Todo", sin imponer el zoom mínimo de legibilidad.
    else if (areaSlugs !== null) fitAll(cy);
    else fitReadable(cy);
  }, [areaSlugs, minimumDegree, focusSlugs]);

  // El layout global contiene también los conceptos de las demás áreas. Al
  // ocultarlos, conservar esas posiciones deja huecos enormes y componentes
  // aparentemente aislados. Recalculamos fuerzas solo con el subgrafo visible.
  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null || focusSlugs !== null) return;

    // Al quitar el área hay que mezclar de nuevo todo el catálogo. Sin este
    // paso convivían las posiciones compactadas del área con las posiciones
    // globales antiguas de los nodos que reaparecían.
    if (areaSlugs === null && !hadAreaFilterRef.current) return;
    hadAreaFilterRef.current = areaSlugs !== null;

    const nodes = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
    if (nodes.length === 0) return;
    const edges = cy.edges().filter((edge) =>
      edge.visible() && edge.source().visible() && edge.target().visible(),
    );
    const elements = nodes.union(edges).union(nodes.parents());
    const layout = elements.layout(forceLayout(separationRef.current));
    layout.one("layoutstop", () => {
      separateOverlaps(cy, 16 + separationRef.current * 0.5);
      fitAll(cy);
    });
    layout.run();
    return () => { layout.stop(); };
  }, [areaSlugs, focusSlugs, minimumDegree]);

  function toggleType(code: string): void {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  if (error !== null) {
    return <ErrorNotice title="No se pudo dibujar el mapa" cause={error} />;
  }

  return (
    <div className="map">
      <div className="map-canvas">
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
        {graph !== null && (
          <div className="map-controls" aria-label="Controles del mapa">
            <div className="map-control-buttons">
              <button type="button" onClick={() => zoomBy(1.25)} title="Acercar" aria-label="Acercar">+</button>
              <button type="button" onClick={() => zoomBy(0.8)} title="Alejar" aria-label="Alejar">−</button>
              <button type="button" onClick={showAll}>Todo</button>
              <button type="button" onClick={redistribute}>Redistribuir</button>
            </div>
            <div className="map-focus-control">
              <label><span>Buscar / foco</span><input list="map-concepts" value={search} onChange={(event) => chooseFocus(event.target.value)} placeholder="Nombre o slug" /></label>
              <datalist id="map-concepts">{graph.nodes.map((node) => <option key={node.slug} value={node.name}>{node.slug}</option>)}</datalist>
              <label><span>Saltos</span><select value={focusDepth} onChange={(event) => setFocusDepth(Number(event.target.value))}><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
              {focusSlug !== null && <button type="button" onClick={clearFocus}>Quitar foco</button>}
            </div>
            <label className="map-separation">
              <span>Separación</span>
              <input
                type="range"
                min="20"
                max="100"
                step="5"
                value={separation}
                onChange={(event) => setSeparation(Number(event.target.value))}
                onPointerUp={redistribute}
                onKeyUp={redistribute}
              />
              <output>{separation}</output>
            </label>
            <label className="map-area-filter">
              <span>Área</span>
              <select value={area} onChange={(event) => setArea(event.target.value)}>
                <option value="">Todo el catálogo</option>
                {domains.map((domain) => <option key={domain.id} value={domain.code}>{domain.name}</option>)}
              </select>
            </label>
            <label className="map-label-mode">
              <span>Etiquetas</span>
              <select value={labelMode} onChange={(event) => setLabelMode(event.target.value as LabelMode)}>
                <option value="smart">Inteligentes</option>
                <option value="all">Todas</option>
                <option value="none">Ninguna</option>
              </select>
            </label>
            <label className="map-minimum-degree">
              <span>Conexiones mín.</span>
              <select value={minimumDegree} onChange={(event) => setMinimumDegree(Number(event.target.value))}>
                <option value="0">Todas</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
                <option value="5">5+</option>
              </select>
            </label>
          </div>
        )}
        {graph === null ? (
          <p className="loading">Calculando disposicion…</p>
        ) : (
          <p className="map-hint">
            Arrastra para recorrer el lienzo · rueda para acercar · clic para abrir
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
