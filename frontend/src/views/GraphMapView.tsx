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
import klay from "cytoscape-klay";
import type { Core, EdgeSingular, ElementDefinition, NodeSingular } from "cytoscape";
import { api, ApiError, asApiError } from "../api/client.js";
import { GRAPH_PERSPECTIVES, type Domain, type Graph, type GraphPerspective } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { useI18n, type Locale } from "../i18n.js";
import { navigate } from "../router.js";
import { perspectiveLabel, typesInPerspective } from "../relationSemantics.js";
import { describePolicy, styleFor, type RelationStyleMap } from "../relationStyle.js";
import { getGraphLayoutProfile, graphLayoutOptions, isStructuralForLayout, type GraphLayoutScope } from "../graphLayout.js";

interface Props {
  styles: RelationStyleMap;
  domains: Domain[];
  knowledgeSpace: string;
  /**
   * Concepto en el que abrir el mapa ya enfocado, si se llego desde una ficha.
   * Llegar al mapa completo y tener que buscar tu nodo entre doscientos es
   * exactamente lo que el mini-grafo de la ficha existe para evitar.
   */
  focus?: string | undefined;
  perspective?: string | undefined;
}

/*
 * Colores de los estados, en linea con :root de styles.css. Cytoscape pinta en
 * canvas y no puede leer `var(--...)`, asi que hay que mantener estos cuatro a
 * mano en cada retoque de paleta.
 *
 * El borde "publicado" usaba el acento (--focus) en vez de --state-published.
 * Eso desalineaba el mapa del resto de la interfaz: en todas partes —salud del
 * sistema, cuenta activa, mensajes de exito— "publicado/vigente" se lee en
 * menta, y --focus queda reservado para foco de teclado, seleccion y el trazo
 * de "dependency" en el grafo categorico de relaciones (relationStyle.ts). Un
 * nodo publicado con borde azul competia visualmente con esas aristas.
 */
const NODE_FILL = "#151515"; // == --panel-raised
const NODE_BORDER_PUBLISHED = "#68b99c"; // == --state-published. Estado: este concepto esta vigente.
const NODE_BORDER_DEPRECATED = "#c96f68"; // == --state-deprecated
const NODE_TEXT = "#ffffff"; // == --ink
const DEFAULT_SEPARATION = 45;
const STRUCTURAL_RELATIONS = new Set(["requires", "required_by", "part_of", "implements", "runs_on", "hosts"]);
cytoscape.use(fcose);
cytoscape.use(klay);

function forceLayout(nodeCount: number, edgeCount: number, scope: GraphLayoutScope, separation: number) {
  return graphLayoutOptions(getGraphLayoutProfile(nodeCount, edgeCount, scope, separation));
}

function elementsForLayout(cy: Core, scope: GraphLayoutScope) {
  const nodes = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
  const edges = cy.edges().filter((edge) =>
    edge.visible()
      && edge.source().visible()
      && edge.target().visible()
      && (scope === "filtered" || isStructuralForLayout(String(edge.data("type")))),
  );
  return nodes.union(edges).union(nodes.parents());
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

/** KLAY ya garantiza separación; esta pasada costosa solo hace falta tras fCoSE. */
function separateFilteredOverlaps(cy: Core, profile: ReturnType<typeof getGraphLayoutProfile>): void {
  if (profile.scope === "filtered") separateOverlaps(cy, profile.overlapGap);
}

/** Muestra todo el grafo real; excluye los padres compuestos del encuadre. */
function fitAll(cy: Core): void {
  const nodes = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
  if (nodes.length === 0) return;
  cy.resize();
  const padding = Math.max(20, Math.min(56, Math.min(cy.width(), cy.height()) * 0.055));
  cy.fit(nodes, padding);
}

/** Centra el resultado del foco, sin dejar que un único nodo ocupe la pantalla. */
function fitFocus(cy: Core, slugs: ReadonlySet<string>): void {
  const nodes = cy.nodes('[isCluster = "no"]').filter(
    (node) => node.visible() && slugs.has(node.id()),
  );
  if (nodes.length === 0) return;
  cy.resize();
  cy.fit(nodes, 96);
  if (cy.zoom() > 1.6) {
    cy.zoom(1.6);
    cy.center(nodes);
  }
}

type LabelMode = "smart" | "all" | "none";
interface MapSelection { kind: "node" | "edge"; title: string; detail: string; slug?: string; color?: string }

const MAP_COPY = {
  es: { perspective: "Perspectiva", controls: "Controles del mapa", showControls: "Mostrar controles", hideControls: "Ocultar controles", showLegend: "Mostrar leyenda", hideLegend: "Ocultar leyenda", openConcept: "Abrir concepto", selected: "Elemento seleccionado", view: "Vista", zoomOut: "Alejar", zoomIn: "Acercar", fit: "Encajar", fitTitle: "Mostrar y encajar todo el mapa", redistribute: "Redistribuir", redistributeTitle: "Recalcular la posición de los nodos", focus: "Foco", search: "Buscar concepto", searchPlaceholder: "Buscar concepto…", hops: "Saltos", clearFocus: "Quitar foco", filters: "Filtros", area: "Área", allCatalog: "Todo el catálogo", labels: "Etiquetas", smart: "Inteligentes", all: "Todas", none: "Ninguna", minimumConnections: "Conexiones mín.", distribution: "Distribución", separation: "Separación", compact: "Compacta", balanced: "Equilibrada", wide: "Amplia", loading: "Calculando disposición…", hint: "Arrastra para recorrer · rueda para acercar · pasa el cursor para ver detalles · clic para abrir", touchHint: "Arrastra para recorrer · pellizca para acercar · gira con dos dedos para rotar 360° · toca para inspeccionar", relationTypes: "Tipos de relación", nodes: "Nodos", nodeLegend: "El tamaño representa el grado: cuántas relaciones vigentes tocan el concepto. Borde rojo discontinuo = concepto deprecado.", concepts: "conceptos", edges: "relaciones", concept: "Concepto", noRelations: "sin relaciones visibles", relationType: "tipo de relación", relationTypesCount: "tipos de relación", identified: "identificados sobre cada línea", error: "No se pudo dibujar el mapa" },
  en: { perspective: "Perspective", controls: "Map controls", showControls: "Show controls", hideControls: "Hide controls", showLegend: "Show legend", hideLegend: "Hide legend", openConcept: "Open concept", selected: "Selected item", view: "View", zoomOut: "Zoom out", zoomIn: "Zoom in", fit: "Fit", fitTitle: "Show and fit the entire map", redistribute: "Rearrange", redistributeTitle: "Recalculate node positions", focus: "Focus", search: "Search concept", searchPlaceholder: "Search concept…", hops: "Hops", clearFocus: "Clear focus", filters: "Filters", area: "Area", allCatalog: "Entire catalog", labels: "Labels", smart: "Smart", all: "All", none: "None", minimumConnections: "Min. connections", distribution: "Layout", separation: "Spacing", compact: "Compact", balanced: "Balanced", wide: "Wide", loading: "Calculating layout…", hint: "Drag to pan · scroll to zoom · hover for details · click to open", touchHint: "Drag to pan · pinch to zoom · twist with two fingers to rotate 360° · tap to inspect", relationTypes: "Relationship types", nodes: "Nodes", nodeLegend: "Size represents degree: the number of active relationships touching the concept. Dashed red border = deprecated concept.", concepts: "concepts", edges: "relationships", concept: "Concept", noRelations: "no visible relationships", relationType: "relationship type", relationTypesCount: "relationship types", identified: "identified on each line", error: "The map could not be drawn" },
} as const;

const EN_RELATION_LABELS: Record<string, string> = {
  requires: "Requires", required_by: "Is required by", uses: "Uses", implements: "Implements", part_of: "Is part of",
  runs_on: "Runs on", hosts: "Hosts", produces: "Produces", produced_by: "Is produced by", encapsulates: "Encapsulates",
  encapsulated_by: "Is encapsulated by", secures: "Secures", secured_by: "Is secured by", exposes: "Exposes",
  exposed_by: "Is exposed by", alternative_to: "Is an alternative to", compares_with: "Compares with", succeeds: "Succeeds",
  preceded_by: "Is preceded by",
};
const EN_KIND_LABELS: Record<string, string> = {
  abstract_concept: "Abstract concept", "Concepto abstracto": "Abstract concept", protocol: "Protocol", Protocolo: "Protocol",
  tool: "Tool", Herramienta: "Tool", algorithm: "Algorithm", Algoritmo: "Algorithm", operating_system: "Operating system",
  "Sistema operativo": "Operating system", language: "Programming language", "Lenguaje de programacion": "Programming language",
  "Lenguaje de programación": "Programming language",
};

function relationLabel(code: string, fallback: string, locale: Locale): string { return locale === "en" ? EN_RELATION_LABELS[code] ?? fallback : fallback; }
function kindLabel(value: unknown, locale: Locale, fallback: string): string {
  const label = typeof value === "string" && value !== "" ? value : fallback;
  return locale === "en" ? EN_KIND_LABELS[label] ?? label : label;
}
function separationName(value: number, locale: Locale): string {
  const copy = MAP_COPY[locale];
  return value < 34 ? copy.compact : value < 68 ? copy.balanced : copy.wide;
}

function isPerspective(value: unknown): value is GraphPerspective {
  return typeof value === "string" && (GRAPH_PERSPECTIVES as readonly string[]).includes(value);
}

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

export function GraphMapView({ styles, domains, knowledgeSpace, focus, perspective: initialPerspective }: Props) {
  const { locale } = useI18n();
  const copy = MAP_COPY[locale];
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
  const [search, setSearch] = useState(focus ?? "");
  const [focusSlug, setFocusSlug] = useState<string | null>(focus ?? null);
  const [focusDepth, setFocusDepth] = useState(1);
  const [perspective, setPerspective] = useState<GraphPerspective>(
    isPerspective(initialPerspective) ? initialPerspective : "all",
  );
  const [selection, setSelection] = useState<MapSelection | null>(null);
  // Los paneles arrancan visibles para que sus herramientas sigan siendo
  // descubribles; "plegable" significa que el usuario puede ganar espacio,
  // no que tenga que adivinar dónde se han escondido los controles.
  const [controlsOpen, setControlsOpen] = useState(true);
  const [legendOpen, setLegendOpen] = useState(true);
  const separationRef = useRef(DEFAULT_SEPARATION);
  const hadAreaFilterRef = useRef(false);
  const appliedInitialPerspective = useRef(false);

  useEffect(() => { separationRef.current = separation; }, [separation]);

  useEffect(() => {
    let cancelled = false;
    if (area === "") {
      setAreaSlugs(null);
      return () => { cancelled = true; };
    }
    api.concepts({ status: "published", usedByDomain: area, knowledgeSpace }).then((result) => {
      if (!cancelled) setAreaSlugs(new Set(result.items.map((concept) => concept.slug)));
    }).catch(() => {
      if (!cancelled) setAreaSlugs(new Set());
    });
    return () => { cancelled = true; };
  }, [area, knowledgeSpace]);

  useEffect(() => {
    let cancelled = false;
    setGraph(null);
    setError(null);

    api
      .graph(knowledgeSpace)
      .then((data) => {
        if (!cancelled) setGraph(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [knowledgeSpace]);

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
          classes: STRUCTURAL_RELATIONS.has(edge.type) ? "catalog-structural" : "catalog-contextual",
          data: {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: edge.type,
            label: relationLabel(edge.type, edge.label, locale),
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
            // Nunca parte una palabra por la mitad (p. ej. "fic / heros").
            // Si una etiqueta necesita varias líneas, usa únicamente sus espacios.
            "text-overflow-wrap": "whitespace",
            "text-max-width": "190px",
            "text-outline-color": "#000000", // == --ground
            "text-outline-width": 4,
          },
        },
        {
          selector: 'node[status = "deprecated"]',
          style: { "border-color": NODE_BORDER_DEPRECATED, "border-style": "dashed" },
        },
        {
          selector: "node.label-visible.labels-readable",
          style: { label: "data(label)" },
        },
        {
          // La etiqueta bajo el cursor permanece legible incluso con mucho
          // zoom-out; su tamaño de modelo se compensa según el zoom actual.
          selector: "node.label-hovered, node.related-label, node.edge-endpoint-label",
          style: { label: "data(label)", "font-size": "data(hoverFontSize)" },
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
        {
          // En la vista global todas las relaciones siguen dibujadas, pero las
          // contextuales no compiten visualmente con la columna vertebral.
          selector: "edge.catalog-overview.catalog-contextual",
          style: { opacity: 0.18, width: 1 },
        },
        {
          selector: "edge.catalog-overview.catalog-structural",
          style: { opacity: 0.88 },
        },
        {
          // Al inspeccionar un nodo, el tipo se escribe sobre cada arista: así
          // no hay que deducir qué nombre del tooltip corresponde a qué línea.
          selector: "edge.relation-context",
          style: {
            label: "data(label)",
            color: "data(color)",
            "font-family": "Inter, Segoe UI, sans-serif",
            "font-size": "data(contextFontSize)",
            "font-weight": 600,
            "text-background-color": "#000000", // == --ground
            "text-background-opacity": 0.92,
            "text-background-padding": "4px",
            "text-background-shape": "roundrectangle",
            "text-rotation": "autorotate",
            "text-margin-y": -7,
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
          // Ambar y no azul a proposito: --focus ya esta en uso en el mismo
          // lienzo como color de las aristas "dependency" (relationStyle.ts),
          // y una seleccion en ese tono se confundiria con esa arista en vez
          // de leerse como "esto esta seleccionado". El ambar es una familia
          // de atencion propia, sin significado previo en el mapa.
          selector: "node:selected",
          style: { "border-width": 3, "border-color": "#b49a62" }, // == --warning
        },
        {
          // El nodo enfocado se marca en la misma familia que ":selected"
          // (jerarquia de atencion, no un segundo acento): mismo ambar, mas
          // claro por ser el foco explicito y no una seleccion de paso. El
          // relleno es neutro — el borde ya dice "mira aqui", el relleno no
          // necesita repetirlo con un color propio.
          selector: ".focus-root",
          style: { "border-width": 4, "border-color": "#d5b66f", "background-color": "#151515" },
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

    const updateSemanticZoom = (): void => {
      const zoom = cy.zoom();
      const readable = zoom >= 0.72;
      const compensatedNodeFont = Math.min(52, Math.max(14, 14 / zoom));
      const compensatedEdgeFont = Math.min(44, Math.max(11, 11 / zoom));
      cy.nodes('[isCluster = "no"]')
        .toggleClass("labels-readable", readable)
        .data("hoverFontSize", compensatedNodeFont);
      cy.edges().data("contextFontSize", compensatedEdgeFont);
    };
    updateSemanticZoom();

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const interactionCopy = MAP_COPY[locale];
    const clearInspection = (): void => {
      cy.nodes('[isCluster = "no"]').removeClass("dimmed related-label label-hovered edge-endpoint-label");
      cy.edges().removeClass("dimmed highlighted relation-context");
    };
    const inspectNode = (node: NodeSingular): MapSelection => {
      clearInspection();
      node.addClass("label-hovered");
      cy.nodes('[isCluster = "no"]').addClass("dimmed");
      cy.edges().addClass("dimmed");
      node.removeClass("dimmed");
      node.neighborhood('node[isCluster = "no"]').filter((neighbor) => neighbor.visible()).addClass("related-label").removeClass("dimmed");
      node.connectedEdges().filter((edge) => edge.visible()).removeClass("dimmed").addClass("highlighted relation-context");
      const labels = [...new Set(node.connectedEdges().filter((edge) => edge.visible()).map((edge) => edge.data("label") as string))];
      return { kind: "node", slug: node.data("slug") as string, title: node.data("label") as string, detail: labels.length === 0 ? `${kindLabel(node.data("kind"), locale, interactionCopy.concept)} · ${interactionCopy.noRelations}` : `${kindLabel(node.data("kind"), locale, interactionCopy.concept)} · ${labels.length} ${labels.length === 1 ? interactionCopy.relationType : interactionCopy.relationTypesCount}; ${interactionCopy.identified}` };
    };
    const inspectEdge = (edge: EdgeSingular): MapSelection => {
      clearInspection();
      cy.nodes('[isCluster = "no"]').addClass("dimmed"); cy.edges().addClass("dimmed");
      edge.removeClass("dimmed").addClass("highlighted relation-context");
      edge.source().removeClass("dimmed").addClass("edge-endpoint-label");
      edge.target().removeClass("dimmed").addClass("edge-endpoint-label");
      return { kind: "edge", title: edge.data("label") as string, detail: `${edge.source().data("label")} → ${edge.target().data("label")}`, color: edge.data("color") as string };
    };

    cy.on("tap", 'node[isCluster = "no"]', (event) => {
      const node = event.target as NodeSingular;
      if (finePointer.matches) navigate({ view: "article", slug: node.data("slug") as string });
      else setSelection(inspectNode(node));
    });
    // Un clic/tap fija la relación en el panel tanto con ratón como en táctil.
    // El hover sigue siendo una previsualización efímera en escritorio.
    cy.on("tap", "edge", (event) => {
      setSelection(inspectEdge(event.target as EdgeSingular));
    });
    cy.on("tap", (event) => { if (event.target === cy) { clearInspection(); setSelection(null); } });

    cy.on("mouseover", 'node[isCluster = "no"]', (event) => {
      if (!finePointer.matches) return;
      const node = event.target as NodeSingular;
      inspectNode(node);
      // Los padres compuestos solo agrupan el layout. Atenuar uno atenua por
      // herencia visual a todos sus hijos, incluso al foco y sus vecinos.
      // Por eso el estado hover se aplica exclusivamente a entidades reales.
    });

    cy.on("mouseout", 'node[isCluster = "no"]', (event) => {
      if (!finePointer.matches) return;
      cy.nodes('[isCluster = "no"]').removeClass("dimmed");
      cy.edges().removeClass("dimmed highlighted relation-context");
      cy.nodes('[isCluster = "no"]').removeClass("related-label");
      const node = event.target as NodeSingular;
      node.removeClass("label-hovered");
    });

    cy.on("mouseover", "edge", (event) => {
      if (!finePointer.matches) return;
      const edge = event.target as EdgeSingular;
      inspectEdge(edge);
    });
    cy.on("mouseout", "edge", () => {
      if (!finePointer.matches) return;
      cy.nodes('[isCluster = "no"]').removeClass("dimmed");
      cy.edges().removeClass("dimmed highlighted relation-context");
    });
    cy.on("zoom", updateSemanticZoom);

    // Cytoscape ofrece pan y pinch-zoom, pero no rotación de viewport. El gesto
    // de torsión rota las posiciones de los nodos alrededor del punto medio de
    // los dedos. Las etiquetas siguen horizontales y el pinch nativo continúa
    // funcionando a la vez. Se aplica el delta incremental, por lo que no hay
    // topes: el usuario puede recorrer libremente los 360 grados.
    let previousTouchAngle: number | null = null;
    const touchAngle = (event: TouchEvent): number | null => event.touches.length === 2
      ? Math.atan2(event.touches[1]!.clientY - event.touches[0]!.clientY, event.touches[1]!.clientX - event.touches[0]!.clientX)
      : null;
    const beginTouchRotation = (event: TouchEvent): void => { previousTouchAngle = touchAngle(event); };
    const rotateWithTouches = (event: TouchEvent): void => {
      const angle = touchAngle(event);
      if (angle === null || previousTouchAngle === null) { previousTouchAngle = angle; return; }
      let delta = angle - previousTouchAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      previousTouchAngle = angle;
      if (Math.abs(delta) < 0.002) return;
      const first = event.touches[0]!; const second = event.touches[1]!;
      const rect = container.getBoundingClientRect();
      const renderedCenter = { x: (first.clientX + second.clientX) / 2 - rect.left, y: (first.clientY + second.clientY) / 2 - rect.top };
      const pan = cy.pan(); const zoom = cy.zoom();
      const center = { x: (renderedCenter.x - pan.x) / zoom, y: (renderedCenter.y - pan.y) / zoom };
      const cosine = Math.cos(delta); const sine = Math.sin(delta);
      cy.batch(() => cy.nodes('[isCluster = "no"]').filter((node) => node.visible()).positions((node) => {
        const position = node.position(); const x = position.x - center.x; const y = position.y - center.y;
        return { x: center.x + x * cosine - y * sine, y: center.y + x * sine + y * cosine };
      }));
    };
    const endTouchRotation = (event: TouchEvent): void => { previousTouchAngle = touchAngle(event); };
    container.addEventListener("touchstart", beginTouchRotation, { passive: true });
    container.addEventListener("touchmove", rotateWithTouches, { passive: true });
    container.addEventListener("touchend", endTouchRotation, { passive: true });
    container.addEventListener("touchcancel", endTouchRotation, { passive: true });

    // El contenedor no tiene su tamano definitivo dentro del grid cuando arranca
    // el layout, asi que hay que reencuadrar despues. Y el layout `cose` es
    // asincrono aunque no anime: reencuadrar antes de `layoutstop` ajusta a unas
    // posiciones que todavia no son las finales y deja el grafo fuera de vista.
    let laidOut = false;
    const refit = (): void => {
      if (!laidOut) return;
      if (focus !== undefined) fitFocus(cy, new Set([focus]));
      else fitAll(cy);
    };

    cy.one("layoutstop", () => {
      laidOut = true;
      const profile = getGraphLayoutProfile(graph.nodes.length, graph.edges.length, "global", DEFAULT_SEPARATION);
      separateFilteredOverlaps(cy, profile);
      if (focus !== undefined) fitFocus(cy, new Set([focus]));
      else fitAll(cy);
    });

    const observer = new ResizeObserver(refit);
    observer.observe(container);

    cyRef.current = cy;
    elementsForLayout(cy, "global")
      .layout(forceLayout(graph.nodes.length, graph.edges.length, "global", DEFAULT_SEPARATION))
      .run();
    return () => {
      container.removeEventListener("touchstart", beginTouchRotation);
      container.removeEventListener("touchmove", rotateWithTouches);
      container.removeEventListener("touchend", endTouchRotation);
      container.removeEventListener("touchcancel", endTouchRotation);
      observer.disconnect();
      cy.destroy();
      cyRef.current = null;
      setSelection(null);
    };
  }, [graph, styles, locale, focus]);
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
    const profile = getGraphLayoutProfile(
      cy.nodes('[isCluster = "no"]').filter((node) => node.visible()).length,
      cy.edges().filter((edge) => edge.visible()).length,
      areaSlugs === null ? "global" : "filtered",
      separationRef.current,
    );
    separateFilteredOverlaps(cy, profile);
    fitAll(cy);
  }, [labelMode, graph, areaSlugs]);

  function redistribute(nextSeparation = separation): void {
    const cy = cyRef.current;
    if (cy === null) return;
    cy.resize();
    const visibleNodes = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
    const visibleEdges = cy.edges().filter((edge) => edge.visible() && edge.source().visible() && edge.target().visible());
    const scope = areaSlugs === null && focusSlugs === null ? "global" : "filtered";
    const profile = getGraphLayoutProfile(visibleNodes.length, visibleEdges.length, scope, nextSeparation);
    const layout = elementsForLayout(cy, scope).layout(graphLayoutOptions(profile));
    layout.one("layoutstop", () => {
      separateFilteredOverlaps(cy, profile);
      requestAnimationFrame(() => fitAll(cy));
    });
    layout.run();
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
    if (cy !== null) requestAnimationFrame(() => fitAll(cy));
  }

  /**
   * La perspectiva de la URL se aplica en cuanto hay estilos: en el primer render
   * el mapa de tipos puede estar todavia vacio, y sin esto un enlace con
   * `?perspectiva=dependencias` abriria el mapa completo.
   */
  useEffect(() => {
    if (appliedInitialPerspective.current || styles.size === 0 || perspective === "all") return;
    appliedInitialPerspective.current = true;
    const allowed = typesInPerspective(styles, perspective);
    setHidden(new Set([...styles.keys()].filter((code) => !allowed.has(code))));
  }, [styles, perspective]);

  /**
   * Con una perspectiva puesta, los conceptos que se quedan sin ninguna arista
   * visible se ocultan.
   *
   * Sin esto, "Comparaciones" dejaria doscientos puntos sueltos y cuatro lineas: la
   * nube que las perspectivas existen para evitar. Con la vista completa no aplica —
   * ahi un concepto sin conectar es informacion, no ruido.
   */
  const connectedSlugs = useMemo(() => {
    if (graph === null || perspective === "all") return null;
    const slugs = new Set<string>();
    for (const edge of graph.edges) {
      if (hidden.has(edge.type)) continue;
      slugs.add(edge.source);
      slugs.add(edge.target);
    }
    return slugs;
  }, [graph, hidden, perspective]);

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
        const inPerspective = connectedSlugs === null || connectedSlugs.has(node.id());
        node.style(
          "display",
          degree < minimumDegree || !belongsToArea || !belongsToFocus || !inPerspective
            ? "none"
            : "element",
        );
        node.toggleClass("focus-root", focusSlug === node.id());
      });
      cy.edges().forEach((edge) => {
        const type = edge.data("type") as string;
        const inFocus = focusSlugs === null || (focusSlugs.has(edge.source().id()) && focusSlugs.has(edge.target().id()));
        edge.toggleClass("catalog-overview", areaSlugs === null && focusSlugs === null);
        edge.style("display", hidden.has(type) || !inFocus ? "none" : "element");
      });
    });
  }, [hidden, minimumDegree, areaSlugs, focusSlugs, focusSlug, connectedSlugs, graph]);

  useEffect(() => {
    const cy = cyRef.current;
    if (cy === null) return;
    const visible = cy.nodes('[isCluster = "no"]').filter((node) => node.visible());
    if (visible.length === 0) return;
    const visibleEdges = cy.edges().filter((edge) => edge.visible() && edge.source().visible() && edge.target().visible());
    const scope = areaSlugs === null && focusSlugs === null ? "global" : "filtered";
    const profile = getGraphLayoutProfile(visible.length, visibleEdges.length, scope, separationRef.current);
    separateFilteredOverlaps(cy, profile);
    if (focusSlugs !== null) fitFocus(cy, focusSlugs);
    // Un área es también un conjunto de resultados: se centra completo con la
    // misma vista global que "Todo", sin imponer el zoom mínimo de legibilidad.
    else if (areaSlugs !== null) fitAll(cy);
    else fitAll(cy);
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
    const scope = areaSlugs === null ? "global" : "filtered";
    const profile = getGraphLayoutProfile(nodes.length, edges.length, scope, separationRef.current);
    const layout = elementsForLayout(cy, scope).layout(graphLayoutOptions(profile));
    layout.one("layoutstop", () => {
      separateFilteredOverlaps(cy, profile);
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

  /**
   * Una perspectiva es un PREAJUSTE del filtro que ya existia, no un mecanismo
   * nuevo: selecciona los tipos de su familia y oculta el resto. Con eso, la
   * leyenda sigue funcionando encima (se puede quitar un tipo dentro de la
   * perspectiva) y no hay dos caminos distintos por los que una arista pueda
   * desaparecer.
   *
   * Se filtra en el cliente y no pidiendo otro grafo: la respuesta ya esta en
   * memoria, asi que cambiar de perspectiva no pierde el contexto ni espera a la
   * red — que es justo lo que se pedia de ellas.
   */
  function choosePerspective(next: GraphPerspective): void {
    setPerspective(next);
    if (next === "all") {
      setHidden(new Set());
      return;
    }
    const allowed = typesInPerspective(styles, next);
    setHidden(new Set([...styles.keys()].filter((code) => !allowed.has(code))));
  }

  if (error !== null) {
    return <ErrorNotice title={copy.error} cause={error} />;
  }

  return (
    <div className={`map${controlsOpen ? " controls-open" : ""}${legendOpen ? " legend-open" : ""}`}>
      {graph !== null && !controlsOpen && <button type="button" className="map-controls-toggle map-panel-icon-button" aria-label={copy.showControls} title={copy.showControls} aria-expanded="false" aria-controls="map-controls" onClick={() => setControlsOpen(true)}><MapPanelIcon kind="controls" /></button>}
      {/*
        Riel de ancho fijo, simetrico al de la leyenda al otro lado del
        lienzo: cada grupo es una seccion vertical (`.legend-group`, la misma
        clase que ya separa los grupos de la leyenda), no una caja propia
        compitiendo en ancho con las demas. Foco abre el riel porque es lo
        primero que se busca al abrirlo, igual que la busqueda encabeza el
        indice de conceptos.
      */}
      {graph !== null && (
        <aside className={`map-controls-rail${controlsOpen ? " is-open" : ""}`} id="map-controls" aria-label={copy.controls}>
          <button type="button" className="map-panel-collapse map-panel-icon-button" aria-label={copy.hideControls} title={copy.hideControls} aria-expanded="true" aria-controls="map-controls" onClick={() => setControlsOpen(false)}>
            <MapPanelIcon kind="collapse-left" />
            <span>{copy.hideControls}</span>
          </button>

          <div className="legend-group">
            <h2 className="legend-title">{copy.focus}</h2>
            <label className="map-rail-field">
              <span className="sr-only">{copy.search}</span>
              <input list="map-concepts" value={search} onChange={(event) => chooseFocus(event.target.value)} placeholder={copy.searchPlaceholder} />
            </label>
            <datalist id="map-concepts">{graph.nodes.map((node) => <option key={node.slug} value={node.name}>{node.slug}</option>)}</datalist>
            <label className="map-rail-field">
              <span>{copy.hops}</span>
              <select value={focusDepth} onChange={(event) => setFocusDepth(Number(event.target.value))}>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </label>
            {focusSlug !== null && (
              <button type="button" className="button is-quiet is-block map-rail-action" onClick={clearFocus}>{copy.clearFocus}</button>
            )}
          </div>

          <div className="legend-group">
            <h2 className="legend-title">{copy.view}</h2>
            <div className="map-rail-zoom">
              <button type="button" className="button map-rail-zoom-button" onClick={() => zoomBy(0.8)} title={copy.zoomOut} aria-label={copy.zoomOut}>−</button>
              <button type="button" className="button map-rail-zoom-button" onClick={() => zoomBy(1.25)} title={copy.zoomIn} aria-label={copy.zoomIn}>+</button>
            </div>
            <button type="button" className="button is-block map-rail-action" onClick={showAll} title={copy.fitTitle}>{copy.fit}</button>
            <button type="button" className="button is-block map-rail-action" onClick={() => redistribute(separation)} title={copy.redistributeTitle}>{copy.redistribute}</button>
          </div>

          <div className="legend-group">
            <h2 className="legend-title">{copy.filters}</h2>
            {/*
              La perspectiva va primero porque es el filtro mas grueso: elige
              QUE PREGUNTA se le hace al mapa, y las demas opciones acotan la
              respuesta.
            */}
            <label className="map-rail-field">
              <span>{copy.perspective}</span>
              <select value={perspective} onChange={(event) => choosePerspective(event.target.value as GraphPerspective)}>
                {GRAPH_PERSPECTIVES.map((option) => (
                  <option key={option} value={option}>{perspectiveLabel(option, locale)}</option>
                ))}
              </select>
            </label>
            <label className="map-rail-field">
              <span>{copy.area}</span>
              <select value={area} onChange={(event) => setArea(event.target.value)}>
                <option value="">{copy.allCatalog}</option>
                {domains.map((domain) => <option key={domain.id} value={domain.code}>{domain.name}</option>)}
              </select>
            </label>
            <label className="map-rail-field">
              <span>{copy.labels}</span>
              <select value={labelMode} onChange={(event) => setLabelMode(event.target.value as LabelMode)}>
                <option value="smart">{copy.smart}</option>
                <option value="all">{copy.all}</option>
                <option value="none">{copy.none}</option>
              </select>
            </label>
            <label className="map-rail-field">
              <span>{copy.minimumConnections}</span>
              <select value={minimumDegree} onChange={(event) => setMinimumDegree(Number(event.target.value))}>
                <option value="0">{copy.all}</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
                <option value="5">5+</option>
              </select>
            </label>
          </div>

          <div className="legend-group">
            <h2 className="legend-title">{copy.distribution}</h2>
            <label className="map-rail-field">
              <span>{copy.separation}</span>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={separation}
                aria-valuetext={`${separationName(separation, locale)}, ${separation}`}
                onChange={(event) => setSeparation(Number(event.target.value))}
                onPointerUp={(event) => redistribute(Number(event.currentTarget.value))}
                onKeyUp={(event) => {
                  if (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") {
                    redistribute(Number(event.currentTarget.value));
                  }
                }}
              />
              <output>{separationName(separation, locale)} · {separation}</output>
            </label>
          </div>
        </aside>
      )}

      <div className="map-canvas">
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
        {selection !== null && <section className="map-context-panel" aria-labelledby="map-selection-title" style={{ borderTopColor: selection.color }}><span className="map-context-eyebrow">{copy.selected}</span><strong id="map-selection-title">{selection.title}</strong><p>{selection.detail}</p>{selection.slug !== undefined && <button type="button" onClick={() => navigate({ view: "article", slug: selection.slug! })}>{copy.openConcept}</button>}</section>}
        {graph === null ? (
          <p className="loading">{copy.loading}</p>
        ) : (
          <p className="map-hint">
            <span className="pointer-fine-hint">{copy.hint}</span><span className="pointer-coarse-hint">{copy.touchHint}</span>
          </p>
        )}
      </div>

      {!legendOpen && <button type="button" className="map-legend-toggle map-panel-icon-button" aria-label={copy.showLegend} title={copy.showLegend} aria-expanded="false" aria-controls="map-legend" onClick={() => setLegendOpen(true)}><MapPanelIcon kind="legend" /></button>}
      <aside className={`map-legend${legendOpen ? " is-open" : ""}`} id="map-legend">
        <button type="button" className="map-panel-collapse map-legend-collapse map-panel-icon-button" aria-label={copy.hideLegend} title={copy.hideLegend} aria-expanded="true" aria-controls="map-legend" onClick={() => setLegendOpen(false)}><MapPanelIcon kind="collapse-right" /></button>
        <div className="legend-group">
          <h2 className="legend-title">{copy.relationTypes}</h2>
          {typesInGraph.map(({ style, count }) => (
            <button
              key={style.code}
              type="button"
              className="legend-item"
              aria-pressed={!hidden.has(style.code)}
              onClick={() => toggleType(style.code)}
              title={describePolicy(style, locale)}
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
                <span className="legend-name">{relationLabel(style.code, style.label, locale)}</span>
                <span className="legend-policy">
                  {style.code} · {count} · {describePolicy(style, locale)}
                </span>
              </span>
            </button>
          ))}
        </div>

        {graph !== null && (
          <div className="legend-group">
            <h2 className="legend-title">{copy.nodes}</h2>
            <p className="legend-policy">
              {copy.nodeLegend}
            </p>
            <p className="legend-count" style={{ marginTop: "0.75rem" }}>
              {graph.nodes.length} {copy.concepts} · {graph.edges.length} {copy.edges}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}

function MapPanelIcon({ kind }: { kind: "controls" | "legend" | "collapse-left" | "collapse-right" }) {
  if (kind === "controls") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h4m4 0h8M4 17h8m4 0h4M8 4v6m8 4v6" /></svg>;
  if (kind === "legend") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="1.5" /><circle cx="6" cy="12" r="1.5" /><circle cx="6" cy="18" r="1.5" /><path d="M10 6h10M10 12h10M10 18h10" /></svg>;
  if (kind === "collapse-left") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>;
}
