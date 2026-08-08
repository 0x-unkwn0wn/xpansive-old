/**
 * Recorridos sobre el grafo publicado. Funciones puras: reciben un snapshot y no
 * tocan nada.
 *
 * ## La pieza que hace correcto todo lo demas
 *
 * Solo se materializa UNA direccion de cada par de tipos: hay aristas `requires`
 * y no hay ninguna `required_by`, porque dibujar las dos seria duplicar la misma
 * afirmacion (decision de la fase 1, ver CLAUDE.md). Asi que recorrer "hacia los
 * fundamentos" no es seguir las aristas hacia adelante: es seguir las `forward`
 * hacia adelante Y las `backward` hacia atras.
 *
 *   docker --runs_on(forward)--> kernel        el kernel esta debajo
 *   kernel --hosts(backward)---> docker        el kernel esta debajo, otra vez
 *
 * Esa es toda la dificultad, y esta resuelta en un sitio (`orientedIndex`) para
 * que ninguna otra funcion tenga que acordarse. `semantic_direction` (0028) es lo
 * que lo hace posible sin adivinar por el sufijo del codigo.
 *
 * ## Ciclos
 *
 * Los tipos con `allow_cycles = false` no pueden tener ciclos DENTRO de su tipo
 * —lo impide la regla de validacion—, pero una lente mezcla varios tipos y ahi un
 * ciclo si es posible. Todo recorrido de aqui lleva conjunto de visitados y tope
 * de profundidad: ninguno depende de que el grafo sea aciclico.
 */
import type {
  GraphPerspective,
  GraphSnapshot,
  LensDirection,
  LensName,
  OrientedIndex,
  OrientedLink,
  SnapshotConcept,
  SnapshotEdge,
  SnapshotRelationType,
} from "./types.js";

/** Topes por defecto. Ninguno es una constante magica suelta: se exportan. */
export const DEFAULT_MAX_DEPTH = 3;
export const DEFAULT_LIMIT = 12;
export const MAX_ALLOWED_DEPTH = 6;
export const MAX_ALLOWED_LIMIT = 50;
/** Expansiones maximas de la busqueda de caminos, para que no explote. */
export const PATH_EXPANSION_BUDGET = 20_000;

function participates(type: SnapshotRelationType, lens: LensName): boolean {
  switch (lens) {
    case "dependencies":
      return type.inDependencies;
    case "learning":
      return type.inLearning;
    case "similarity":
      return type.inSimilarity;
    case "all":
      return true;
  }
}

/**
 * Adyacencia orientada semanticamente para una lente, memorizada en el snapshot.
 *
 * Los tipos `peer` y `neutral` quedan FUERA a proposito: "es alternativa a" no
 * pone a nadie debajo de nadie, y colarlo aqui inventaria prerrequisitos.
 * La comparacion se muestra, pero no ordena.
 */
export function orientedIndex(snapshot: GraphSnapshot, lens: LensName): OrientedIndex {
  const cached = snapshot.memo.oriented.get(lens);
  if (cached !== undefined) return cached;

  const index: OrientedIndex = new Map();
  const ensure = (conceptId: string) => {
    let node = index.get(conceptId);
    if (node === undefined) {
      node = { down: [], up: [] };
      index.set(conceptId, node);
    }
    return node;
  };
  for (const concept of snapshot.concepts) ensure(concept.id);

  for (const edge of snapshot.edges) {
    const type = snapshot.types.get(edge.typeCode);
    if (type === undefined || !participates(type, lens)) continue;
    if (type.direction !== "forward" && type.direction !== "backward") continue;

    // forward: el origen se apoya en el destino. backward lo dice al reves.
    const [lower, upper] =
      type.direction === "forward"
        ? [edge.targetId, edge.sourceId]
        : [edge.sourceId, edge.targetId];

    ensure(upper).down.push({ conceptId: lower, via: type.code, weight: type.weight });
    ensure(lower).up.push({ conceptId: upper, via: type.code, weight: type.weight });
  }

  snapshot.memo.oriented.set(lens, index);
  return index;
}

export function orientedLinks(
  snapshot: GraphSnapshot,
  conceptId: string,
  lens: LensName,
  direction: LensDirection,
): OrientedLink[] {
  return orientedIndex(snapshot, lens).get(conceptId)?.[direction] ?? [];
}

/** Vecinos sin orientar, para afinidad y centralidad. */
export function undirectedNeighbors(
  snapshot: GraphSnapshot,
  conceptId: string,
  lens: LensName = "all",
): Set<string> {
  const found = new Set<string>();
  for (const edge of snapshot.outgoing.get(conceptId) ?? []) {
    const type = snapshot.types.get(edge.typeCode);
    if (type !== undefined && participates(type, lens)) found.add(edge.targetId);
  }
  for (const edge of snapshot.incoming.get(conceptId) ?? []) {
    const type = snapshot.types.get(edge.typeCode);
    if (type !== undefined && participates(type, lens)) found.add(edge.sourceId);
  }
  found.delete(conceptId);
  return found;
}

export interface ReachOptions {
  maxDepth?: number;
  limit?: number;
  /** Un concepto deprecado no se propone como prerrequisito ni como siguiente. */
  includeDeprecated?: boolean;
}

export interface ReachedConcept {
  concept: SnapshotConcept;
  /** Saltos desde el concepto consultado. 1 = directo. */
  depth: number;
  /** Tipos por los que se llego a esta profundidad. Es la explicacion. */
  via: string[];
  /** Producto de los pesos del camino: decae con la distancia. */
  weight: number;
}

function clamp(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(Math.trunc(value), max));
}

/**
 * BFS orientado, por niveles.
 *
 * El resultado sale ordenado por (profundidad, peso, nombre) y RECORTADO despues,
 * lo que garantiza que un tope pequeno se quede con lo cercano e importante y no
 * con lo que el recorrido encontrase primero.
 */
export function reach(
  snapshot: GraphSnapshot,
  rootId: string,
  lens: LensName,
  direction: LensDirection,
  options: ReachOptions = {},
): ReachedConcept[] {
  const maxDepth = clamp(options.maxDepth, DEFAULT_MAX_DEPTH, MAX_ALLOWED_DEPTH);
  const limit = clamp(options.limit, DEFAULT_LIMIT, MAX_ALLOWED_LIMIT);
  const includeDeprecated = options.includeDeprecated ?? false;

  const visited = new Set<string>([rootId]);
  const found: ReachedConcept[] = [];
  let frontier: Array<{ conceptId: string; weight: number }> = [{ conceptId: rootId, weight: 1 }];

  for (let depth = 1; depth <= maxDepth && frontier.length > 0; depth += 1) {
    // Los candidatos de un nivel se acumulan antes de comprometerlos, para poder
    // quedarse con el mejor peso cuando se llega al mismo nodo por dos caminos.
    const candidates = new Map<string, { weight: number; via: Set<string> }>();

    for (const step of frontier) {
      for (const link of orientedLinks(snapshot, step.conceptId, lens, direction)) {
        if (visited.has(link.conceptId)) continue;
        const weight = step.weight * link.weight;
        const current = candidates.get(link.conceptId);
        if (current === undefined) {
          candidates.set(link.conceptId, { weight, via: new Set([link.via]) });
        } else {
          current.via.add(link.via);
          if (weight > current.weight) current.weight = weight;
        }
      }
    }

    const next: Array<{ conceptId: string; weight: number }> = [];
    for (const [conceptId, candidate] of candidates) {
      visited.add(conceptId);
      const concept = snapshot.conceptById.get(conceptId);
      if (concept === undefined) continue;
      // Se sigue recorriendo A TRAVES de un deprecado aunque no se muestre: el
      // concepto se retiro, la dependencia que documentaba no.
      next.push({ conceptId, weight: candidate.weight });
      if (!includeDeprecated && concept.status === "deprecated") continue;
      found.push({
        concept,
        depth,
        via: [...candidate.via].sort(),
        weight: Number(candidate.weight.toFixed(4)),
      });
    }
    frontier = next;
  }

  found.sort(
    (a, b) =>
      a.depth - b.depth ||
      b.weight - a.weight ||
      a.concept.name.localeCompare(b.concept.name),
  );

  return found.slice(0, limit);
}

export interface DependencyNode {
  concept: SnapshotConcept;
  /** Tipo por el que cuelga de su padre. */
  via: string;
  children: DependencyNode[];
}

/**
 * Dependencias directas en forma de arbol.
 *
 * Un concepto aparece UNA vez en todo el arbol, en la rama donde se encontro
 * primero. Repetirlo en dos ramas no anade informacion —la dependencia compartida
 * es la misma— y en un grafo con ciclos entre tipos distintos seria un bucle.
 */
export function dependencyTree(
  snapshot: GraphSnapshot,
  rootId: string,
  options: { maxDepth?: number; maxChildren?: number } = {},
): DependencyNode[] {
  const maxDepth = clamp(options.maxDepth, 2, 4);
  const maxChildren = clamp(options.maxChildren, 6, 20);
  const seen = new Set<string>([rootId]);

  const build = (conceptId: string, depth: number): DependencyNode[] => {
    if (depth > maxDepth) return [];
    const links = [...orientedLinks(snapshot, conceptId, "dependencies", "down")]
      .filter((link) => !seen.has(link.conceptId))
      .sort((a, b) => b.weight - a.weight || a.via.localeCompare(b.via));

    const nodes: DependencyNode[] = [];
    for (const link of links) {
      if (nodes.length === maxChildren) break;
      if (seen.has(link.conceptId)) continue;
      const concept = snapshot.conceptById.get(link.conceptId);
      if (concept === undefined || concept.status === "deprecated") continue;
      seen.add(link.conceptId);
      nodes.push({ concept, via: link.via, children: [] });
    }
    // Los hijos se expanden despues de fijar el nivel, para que la anchura del
    // primer nivel no dependa de lo profundo que sea su primer hermano.
    for (const node of nodes) node.children = build(node.concept.id, depth + 1);
    return nodes.sort((a, b) => a.concept.name.localeCompare(b.concept.name));
  };

  return build(rootId, 1);
}

/**
 * Conceptos fundamento: los que no dependen de nada y sobre los que si se apoya
 * algo.
 *
 * **No hay columna que los marque, y es deliberado.** Se busco primero: el modelo
 * tiene `concept_kind` (una etiqueta, no una jerarquia), dominios (que agrupan
 * rutas, no conceptos) y bloques (que ordenan una ruta, no el catalogo). Ninguno
 * afirma "esto es un fundamento".
 *
 * Lo que si lo afirma, y sin campos nuevos, es la forma del grafo: un concepto
 * del que cuelgan dependencias y que no cuelga de ninguna ES el suelo de su rama.
 * La segunda condicion (que algo se apoye en el) es la que evita que un concepto
 * recien creado y todavia sin conectar aparezca como fundamento de nada: un nodo
 * aislado no es un cimiento, es un nodo aislado.
 *
 * Si algun dia hace falta marcar a mano un fundamento que el grafo no delata, es
 * una columna booleana y esta funcion pasa a mirarla tambien. No se anade antes
 * de tener el caso.
 */
export function foundationIds(snapshot: GraphSnapshot): Set<string> {
  const index = orientedIndex(snapshot, "dependencies");
  const foundations = new Set<string>();
  for (const [conceptId, node] of index) {
    if (node.down.length > 0 || node.up.length === 0) continue;
    if (snapshot.conceptById.get(conceptId)?.status === "deprecated") continue;
    foundations.add(conceptId);
  }
  return foundations;
}

export interface FoundationDistance {
  /** Saltos hasta el fundamento mas cercano; 0 si lo es; null si no alcanza ninguno. */
  level: number | null;
  isFoundation: boolean;
  nearest: SnapshotConcept | null;
  /** Cuantos fundamentos distintos alcanza a esa distancia minima. */
  reachable: number;
}

/**
 * Distancia al fundamento: cuantos saltos de dependencia hay hasta el suelo.
 *
 * Se expresa en saltos y no en un "nivel 1-5" porque saltos es lo que se mide.
 * Convertirlo en una escala pedagogica seria inventar precision: que Docker este
 * a tres saltos del kernel no dice cuantas horas cuesta.
 */
export function foundationDistance(
  snapshot: GraphSnapshot,
  conceptId: string,
): FoundationDistance {
  const foundations = foundationIds(snapshot);
  if (foundations.has(conceptId)) {
    return {
      level: 0,
      isFoundation: true,
      nearest: snapshot.conceptById.get(conceptId) ?? null,
      reachable: 1,
    };
  }

  const visited = new Set<string>([conceptId]);
  let frontier = [conceptId];
  for (let depth = 1; depth <= 12 && frontier.length > 0; depth += 1) {
    const next: string[] = [];
    const hits: SnapshotConcept[] = [];
    for (const current of frontier) {
      for (const link of orientedLinks(snapshot, current, "dependencies", "down")) {
        if (visited.has(link.conceptId)) continue;
        visited.add(link.conceptId);
        next.push(link.conceptId);
        if (!foundations.has(link.conceptId)) continue;
        const concept = snapshot.conceptById.get(link.conceptId);
        if (concept !== undefined) hits.push(concept);
      }
    }
    if (hits.length > 0) {
      /*
       * Con varios fundamentos a la misma distancia se ensena el que MAS SOSTIENE,
       * no el primero por orden alfabetico. Los dos son correctos —la distancia es
       * la misma— pero "a un salto de Kernel" situa y "a un salto de Registro de
       * contenedores" no, y la diferencia entre los dos es cuanto se apoya en cada
       * uno. Se mide con el grado de entrada de dependencias, que es local y no
       * obliga a calcular la tabla de centralidad para pintar una etiqueta.
       */
      const load = (concept: SnapshotConcept): number =>
        orientedLinks(snapshot, concept.id, "dependencies", "up").length;
      hits.sort((a, b) => load(b) - load(a) || a.name.localeCompare(b.name));
      return { level: depth, isFoundation: false, nearest: hits[0]!, reachable: hits.length };
    }
    frontier = next;
  }

  return { level: null, isFoundation: false, nearest: null, reachable: 0 };
}

export interface PathStep {
  from: SnapshotConcept;
  to: SnapshotConcept;
  via: string;
}

export interface DerivedPath {
  concepts: SnapshotConcept[];
  steps: PathStep[];
  /** Numero de saltos. El mas corto es el primero de la lista. */
  length: number;
  /** Producto de los pesos: entre dos caminos igual de largos, gana el mas fuerte. */
  weight: number;
}

export interface FindPathsOptions {
  lens?: LensName;
  direction?: LensDirection;
  maxDepth?: number;
  maxPaths?: number;
}

/**
 * Caminos derivados entre dos conceptos.
 *
 * **No son rutas de aprendizaje y no se mezclan con ellas.** Una ruta es un objeto
 * editorial: tiene bloques, autoria, version y revision. Esto es una consecuencia
 * de las aristas, se recalcula solo y no lo firma nadie. Van por endpoints
 * distintos, tienen tipos distintos y la interfaz los rotula distinto, porque
 * confundirlos convertiria "el grafo sugiere" en "alguien recomienda".
 *
 * Solo caminos simples: un nodo no se repite dentro de un camino, lo que hace el
 * recorrido inmune a ciclos sin tener que detectarlos.
 */
export function findPaths(
  snapshot: GraphSnapshot,
  fromId: string,
  toId: string,
  options: FindPathsOptions = {},
): DerivedPath[] {
  const lens = options.lens ?? "learning";
  const direction = options.direction ?? "up";
  const maxDepth = clamp(options.maxDepth, 5, MAX_ALLOWED_DEPTH);
  const maxPaths = clamp(options.maxPaths, 3, 10);
  if (fromId === toId) return [];

  const results: DerivedPath[] = [];
  const stack: string[] = [fromId];
  const inStack = new Set<string>([fromId]);
  const viaStack: string[] = [];
  let budget = PATH_EXPANSION_BUDGET;

  const walk = (current: string, weight: number): void => {
    if (budget <= 0) return;
    if (stack.length > maxDepth) return;

    for (const link of orientedLinks(snapshot, current, lens, direction)) {
      if (budget <= 0) return;
      budget -= 1;
      if (inStack.has(link.conceptId)) continue;

      if (link.conceptId === toId) {
        const concepts = [...stack, toId]
          .map((id) => snapshot.conceptById.get(id))
          .filter((concept): concept is SnapshotConcept => concept !== undefined);
        const vias = [...viaStack, link.via];
        if (concepts.length === stack.length + 1) {
          results.push({
            concepts,
            steps: concepts.slice(0, -1).map((from, index) => ({
              from,
              to: concepts[index + 1]!,
              via: vias[index]!,
            })),
            length: concepts.length - 1,
            weight: Number((weight * link.weight).toFixed(4)),
          });
        }
        continue;
      }

      if (stack.length >= maxDepth) continue;
      stack.push(link.conceptId);
      inStack.add(link.conceptId);
      viaStack.push(link.via);
      walk(link.conceptId, weight * link.weight);
      viaStack.pop();
      inStack.delete(link.conceptId);
      stack.pop();
    }
  };

  walk(fromId, 1);

  results.sort((a, b) => a.length - b.length || b.weight - a.weight);
  // Dos caminos con los mismos conceptos pero distinto tipo de arista son el
  // mismo recorrido para quien aprende: se queda el de mas peso, que ya esta
  // delante por el orden anterior.
  const seen = new Set<string>();
  const unique: DerivedPath[] = [];
  for (const path of results) {
    const key = path.concepts.map((concept) => concept.id).join(">");
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(path);
    if (unique.length === maxPaths) break;
  }
  return unique;
}

/** Tipos de relacion que entran en una perspectiva del mapa. */
export function perspectiveTypes(
  snapshot: GraphSnapshot,
  perspective: GraphPerspective,
): Set<string> {
  const codes = new Set<string>();
  for (const type of snapshot.types.values()) {
    const included =
      perspective === "all" ||
      (perspective === "architecture" && type.group === "architecture") ||
      (perspective === "dependencies" && type.inDependencies) ||
      (perspective === "learning" && type.inLearning) ||
      (perspective === "comparisons" &&
        (type.group === "comparison" || type.group === "equivalence"));
    if (included) codes.add(type.code);
  }
  return codes;
}

export interface NeighborhoodEdge {
  id: string;
  sourceSlug: string;
  targetSlug: string;
  type: string;
  label: string;
  /**
   * Si la arista es de las que ordenan el conocimiento (dependencia o
   * aprendizaje) o de las que solo lo matizan. La interfaz la dibuja distinta;
   * sin la distincion, un mini-grafo vuelve a ser una nube.
   */
  emphasis: "primary" | "secondary";
}

export interface NeighborhoodNode {
  slug: string;
  name: string;
  kind: string | null;
  status: SnapshotConcept["status"];
  degree: number;
  /** Saltos desde el concepto central. 0 = el propio concepto. */
  hop: number;
}

export interface Neighborhood {
  nodes: NeighborhoodNode[];
  edges: NeighborhoodEdge[];
  /** Vecinos que existen y no se dibujaron por el tope. */
  hiddenNeighbors: number;
  totalNeighbors: number;
}

/**
 * Vecindad de un concepto, acotada y con variedad de tipos.
 *
 * Es lo que sustituye a "abre el mapa entero y busca tu nodo". Dos decisiones lo
 * hacen legible y las dos importan:
 *
 *  1. **Tope pequeno y explicito** (`maxNeighbors`), con lo que sobra contado en
 *     `hiddenNeighbors` en vez de escondido. El grafo completo sigue a un clic.
 *  2. **Primera pasada por tipo distinto**, igual que hace la portada: ocho
 *     aristas de seis tipos ensenan mas que las ocho mas fuertes, que en un hub
 *     suelen ser todas la misma. Se ordena por `display_priority`, que es
 *     precisamente el campo que existe para esto.
 */
export function neighborhood(
  snapshot: GraphSnapshot,
  rootId: string,
  options: { perspective?: GraphPerspective; maxNeighbors?: number; depth?: number } = {},
): Neighborhood {
  const perspective = options.perspective ?? "all";
  const maxNeighbors = clamp(options.maxNeighbors, 8, 24);
  const depth = clamp(options.depth, 1, 2);
  const allowed = perspectiveTypes(snapshot, perspective);

  const degreeOf = (conceptId: string): number =>
    (snapshot.outgoing.get(conceptId) ?? []).length +
    (snapshot.incoming.get(conceptId) ?? []).length;

  const incidentOf = (conceptId: string): SnapshotEdge[] =>
    [
      ...(snapshot.outgoing.get(conceptId) ?? []),
      ...(snapshot.incoming.get(conceptId) ?? []),
    ].filter((edge) => allowed.has(edge.typeCode));

  const rank = (edge: SnapshotEdge): number =>
    snapshot.types.get(edge.typeCode)?.displayPriority ?? 99;

  const chosen = new Map<string, number>([[rootId, 0]]);
  const selectedEdges = new Map<string, SnapshotEdge>();

  const candidates = incidentOf(rootId)
    .map((edge) => ({
      edge,
      otherId: edge.sourceId === rootId ? edge.targetId : edge.sourceId,
    }))
    .filter(({ otherId }) => snapshot.conceptById.get(otherId) !== undefined)
    .sort(
      (a, b) =>
        rank(a.edge) - rank(b.edge) ||
        degreeOf(b.otherId) - degreeOf(a.otherId) ||
        a.otherId.localeCompare(b.otherId),
    );

  const totalNeighbors = new Set(candidates.map(({ otherId }) => otherId)).size;
  const usedTypes = new Set<string>();
  for (const pass of [0, 1]) {
    for (const { edge, otherId } of candidates) {
      if (chosen.size > maxNeighbors) break;
      if (chosen.has(otherId)) continue;
      if (pass === 0 && usedTypes.has(edge.typeCode)) continue;
      usedTypes.add(edge.typeCode);
      chosen.set(otherId, 1);
      selectedEdges.set(edge.id, edge);
    }
  }

  // Segundo salto solo desde los vecinos ya elegidos y solo con lo que quede de
  // presupuesto: la profundidad se limita por defecto porque el objetivo es
  // situar el concepto, no dibujar el catalogo.
  if (depth >= 2) {
    const firstHop = [...chosen.entries()]
      .filter(([, hop]) => hop === 1)
      .map(([conceptId]) => conceptId);
    for (const neighborId of firstHop) {
      for (const edge of incidentOf(neighborId).sort((a, b) => rank(a) - rank(b))) {
        if (chosen.size > maxNeighbors + 4) break;
        const otherId = edge.sourceId === neighborId ? edge.targetId : edge.sourceId;
        if (!chosen.has(otherId)) {
          if (snapshot.conceptById.get(otherId) === undefined) continue;
          chosen.set(otherId, 2);
        }
        selectedEdges.set(edge.id, edge);
      }
    }
  }

  // Las aristas entre dos nodos ya dibujados se anaden aunque no las eligiera
  // nadie: omitirlas mentiria sobre la forma del vecindario.
  for (const edge of snapshot.edges) {
    if (!allowed.has(edge.typeCode)) continue;
    if (chosen.has(edge.sourceId) && chosen.has(edge.targetId)) {
      selectedEdges.set(edge.id, edge);
    }
  }

  const nodes: NeighborhoodNode[] = [];
  for (const [conceptId, hop] of chosen) {
    const concept = snapshot.conceptById.get(conceptId);
    if (concept === undefined) continue;
    nodes.push({
      slug: concept.slug,
      name: concept.name,
      kind: concept.kind?.code ?? null,
      status: concept.status,
      degree: degreeOf(conceptId),
      hop,
    });
  }

  const edges: NeighborhoodEdge[] = [...selectedEdges.values()].flatMap((edge) => {
    const type = snapshot.types.get(edge.typeCode);
    const source = snapshot.conceptById.get(edge.sourceId);
    const target = snapshot.conceptById.get(edge.targetId);
    if (type === undefined || source === undefined || target === undefined) return [];
    return [
      {
        id: edge.id,
        sourceSlug: source.slug,
        targetSlug: target.slug,
        type: type.code,
        label: type.label,
        emphasis: (type.inDependencies || type.inLearning ? "primary" : "secondary") as
          | "primary"
          | "secondary",
      },
    ];
  });

  return {
    nodes: nodes.sort((a, b) => a.hop - b.hop || a.name.localeCompare(b.name)),
    edges,
    totalNeighbors,
    hiddenNeighbors: Math.max(0, totalNeighbors - nodes.filter((node) => node.hop === 1).length),
  };
}
