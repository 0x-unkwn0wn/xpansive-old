/**
 * Metricas del grafo: centralidad y afinidad. Funciones puras sobre el snapshot.
 *
 * ## Que se mide y para que
 *
 * Nada de esto se le ensena al usuario con su nombre matematico. "Betweenness
 * 0.42" no informa a quien lee sobre TCP; "conecta áreas distintas" informa, y es
 * lo mismo medido. Los numeros existen para poder responder internamente cuatro
 * preguntas —cuales son los conceptos centrales, cuales unen áreas, cuales son
 * muy especificos y cuales influyen mas en el mapa— y para convertirlas en una
 * etiqueta legible (`StructuralRole`).
 *
 * ## Coste
 *
 * Todo se calcula sobre el grafo entero, una sola vez por revision, y se memoriza
 * en el snapshot. Brandes es O(V·E): con el catalogo actual (195 nodos, 209
 * aristas) son decenas de miles de operaciones, milisegundos. La afinidad si es
 * por concepto, pero solo mira candidatos a dos saltos o que compartan ruta, asi
 * que no recorre el catalogo.
 *
 * El dia que esto pese, lo que cambia es donde se guarda —una tabla recalculada
 * al cerrar un merge— y no como se calcula. Por eso la centralidad se pide siempre
 * a traves de `centralityTable`, y ninguna vista llama a Brandes por su cuenta.
 */
import { orientedIndex, undirectedNeighbors } from "./traversal.js";
import type {
  CentralityScores,
  CentralityTable,
  GraphSnapshot,
  SnapshotConcept,
  StructuralRole,
} from "./types.js";

/**
 * Pesos de la afinidad, en un solo sitio y sobrescribibles.
 *
 * Estan expuestos para que un test pueda aislar un factor (ponerlo a 1 y el resto
 * a 0) y comprobar que ese factor hace lo que dice. Sin eso, una puntuacion
 * compuesta es imposible de probar: solo se puede comprobar que "sale un numero".
 */
export interface AffinityWeights {
  /** Hay una arista directa entre los dos. */
  direct: number;
  /** Vecinos en comun, normalizado por el grado del menor. */
  sharedNeighbors: number;
  /** Solapamiento de los TIPOS de arista que usa cada uno (Jaccard). */
  sharedTypes: number;
  /** Aparecen en la misma ruta de aprendizaje. */
  sharedRoutes: number;
  /** Aparecen en el mismo bloque: es la senal editorial mas fuerte. */
  sharedBlocks: number;
  /** Los estudian rutas de la misma área. */
  sharedDomains: number;
  /** Comparten clasificacion (protocolo, herramienta...). */
  sameKind: number;
  /** Cercania en el grafo: 1 / saltos. */
  proximity: number;
}

export const DEFAULT_AFFINITY_WEIGHTS: AffinityWeights = {
  direct: 3,
  sharedNeighbors: 2.5,
  sharedTypes: 0.8,
  sharedRoutes: 1.2,
  sharedBlocks: 2,
  sharedDomains: 0.4,
  sameKind: 0.5,
  proximity: 1.5,
};

export interface AffinityFactor {
  factor: keyof AffinityWeights;
  /** Contribucion ya multiplicada por su peso. */
  score: number;
}

export interface AffinityResult {
  concept: SnapshotConcept;
  /**
   * Puntuacion interna. NO es un porcentaje y no se ensena como tal: solo ordena.
   * Presentarla como "87% de similitud" seria inventar una precision que ninguno
   * de los ocho factores respalda.
   */
  score: number;
  /** Por que se parecen, para poder explicar el orden. */
  factors: AffinityFactor[];
}

export interface AffinityOptions {
  weights?: Partial<AffinityWeights>;
  limit?: number;
  /** Radio de busqueda de candidatos, en saltos. */
  radius?: number;
}

function typesUsedBy(snapshot: GraphSnapshot, conceptId: string): Set<string> {
  const codes = new Set<string>();
  for (const edge of snapshot.outgoing.get(conceptId) ?? []) codes.add(edge.typeCode);
  for (const edge of snapshot.incoming.get(conceptId) ?? []) codes.add(edge.typeCode);
  return codes;
}

/** Conceptos unidos al dado por una arista del grupo `equivalence`. */
export function equivalentIds(snapshot: GraphSnapshot, conceptId: string): Set<string> {
  const found = new Set<string>();
  const collect = (edges: readonly { typeCode: string; sourceId: string; targetId: string }[]) => {
    for (const edge of edges) {
      if (snapshot.types.get(edge.typeCode)?.group !== "equivalence") continue;
      found.add(edge.sourceId === conceptId ? edge.targetId : edge.sourceId);
    }
  };
  collect(snapshot.outgoing.get(conceptId) ?? []);
  collect(snapshot.incoming.get(conceptId) ?? []);
  found.delete(conceptId);
  return found;
}

/**
 * Conceptos afines, ordenados por una puntuacion compuesta.
 *
 * **No es "tiene una arista con esto".** Dos conceptos que no se tocan pueden ser
 * los mas parecidos del catalogo si comparten cinco vecinos y tres rutas, y eso es
 * precisamente lo que una lista de aristas directas no puede decir.
 *
 * Los equivalentes se excluyen: tienen seccion propia en la ficha, y "relacionado
 * con: su propio sinonimo" no informa de nada.
 */
export function affinity(
  snapshot: GraphSnapshot,
  conceptId: string,
  options: AffinityOptions = {},
): AffinityResult[] {
  const weights = { ...DEFAULT_AFFINITY_WEIGHTS, ...options.weights };
  const limit = Math.max(1, Math.min(options.limit ?? 8, 30));
  const radius = Math.max(1, Math.min(options.radius ?? 2, 3));

  const root = snapshot.conceptById.get(conceptId);
  if (root === undefined) return [];

  const ownNeighbors = undirectedNeighbors(snapshot, conceptId, "similarity");
  const ownTypes = typesUsedBy(snapshot, conceptId);
  const ownUses = snapshot.usageByConcept.get(conceptId) ?? [];
  const ownRoutes = new Set(ownUses.map((use) => use.route.id));
  const ownBlocks = new Set(ownUses.map((use) => use.block.id));
  const ownDomains = new Set(ownUses.map((use) => use.domain.code));
  const excluded = equivalentIds(snapshot, conceptId);

  // Candidatos: lo que esta a `radius` saltos mas lo que comparte ruta. Acotarlo
  // asi es lo que evita comparar contra el catalogo entero.
  const distance = new Map<string, number>([[conceptId, 0]]);
  let frontier = [conceptId];
  for (let hop = 1; hop <= radius; hop += 1) {
    const next: string[] = [];
    for (const current of frontier) {
      for (const neighborId of undirectedNeighbors(snapshot, current, "similarity")) {
        if (distance.has(neighborId)) continue;
        distance.set(neighborId, hop);
        next.push(neighborId);
      }
    }
    frontier = next;
  }
  for (const use of ownUses) {
    for (const sibling of snapshot.usageByRoute.get(use.route.id) ?? []) {
      if (!distance.has(sibling.conceptId)) distance.set(sibling.conceptId, radius + 1);
    }
  }

  const results: AffinityResult[] = [];
  for (const [candidateId, hops] of distance) {
    if (candidateId === conceptId || excluded.has(candidateId)) continue;
    const candidate = snapshot.conceptById.get(candidateId);
    if (candidate === undefined || candidate.status === "deprecated") continue;

    const candidateNeighbors = undirectedNeighbors(snapshot, candidateId, "similarity");
    const candidateTypes = typesUsedBy(snapshot, candidateId);
    const candidateUses = snapshot.usageByConcept.get(candidateId) ?? [];

    let shared = 0;
    for (const neighborId of candidateNeighbors) {
      if (neighborId !== conceptId && ownNeighbors.has(neighborId)) shared += 1;
    }
    const sharedTypeCount = [...candidateTypes].filter((code) => ownTypes.has(code)).length;
    const unionTypes = new Set([...candidateTypes, ...ownTypes]).size;
    const sharedRoutes = new Set(
      candidateUses.filter((use) => ownRoutes.has(use.route.id)).map((use) => use.route.id),
    ).size;
    const sharedBlocks = new Set(
      candidateUses.filter((use) => ownBlocks.has(use.block.id)).map((use) => use.block.id),
    ).size;
    const sharedDomains = new Set(
      candidateUses.filter((use) => ownDomains.has(use.domain.code)).map((use) => use.domain.code),
    ).size;

    const raw: AffinityFactor[] = [
      { factor: "direct", score: weights.direct * (ownNeighbors.has(candidateId) ? 1 : 0) },
      {
        factor: "sharedNeighbors",
        score:
          weights.sharedNeighbors *
          (shared === 0
            ? 0
            : shared / Math.max(1, Math.min(ownNeighbors.size, candidateNeighbors.size))),
      },
      {
        factor: "sharedTypes",
        score: weights.sharedTypes * (unionTypes === 0 ? 0 : sharedTypeCount / unionTypes),
      },
      { factor: "sharedRoutes", score: weights.sharedRoutes * Math.min(sharedRoutes, 3) },
      { factor: "sharedBlocks", score: weights.sharedBlocks * Math.min(sharedBlocks, 3) },
      { factor: "sharedDomains", score: weights.sharedDomains * Math.min(sharedDomains, 3) },
      {
        factor: "sameKind",
        score:
          weights.sameKind *
          (root.kind !== null && candidate.kind?.code === root.kind.code ? 1 : 0),
      },
      { factor: "proximity", score: hops > radius ? 0 : weights.proximity / hops },
    ];

    const factors = raw
      .filter((entry) => entry.score > 0)
      .map((entry) => ({ factor: entry.factor, score: Number(entry.score.toFixed(3)) }))
      .sort((a, b) => b.score - a.score);
    const score = factors.reduce((total, entry) => total + entry.score, 0);
    if (score <= 0) continue;
    results.push({ concept: candidate, score: Number(score.toFixed(3)), factors });
  }

  results.sort((a, b) => b.score - a.score || a.concept.name.localeCompare(b.concept.name));
  return results.slice(0, limit);
}

/** Betweenness de Brandes sobre el grafo no dirigido, sin normalizar. */
function betweenness(ids: readonly string[], adjacency: Map<string, string[]>): Map<string, number> {
  const score = new Map<string, number>(ids.map((id) => [id, 0]));

  for (const source of ids) {
    const stack: string[] = [];
    const predecessors = new Map<string, string[]>(ids.map((id) => [id, []]));
    const sigma = new Map<string, number>(ids.map((id) => [id, 0]));
    const distance = new Map<string, number>(ids.map((id) => [id, -1]));
    sigma.set(source, 1);
    distance.set(source, 0);

    const queue: string[] = [source];
    let head = 0;
    while (head < queue.length) {
      const current = queue[head]!;
      head += 1;
      stack.push(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (distance.get(neighbor) === -1) {
          distance.set(neighbor, distance.get(current)! + 1);
          queue.push(neighbor);
        }
        if (distance.get(neighbor) === distance.get(current)! + 1) {
          sigma.set(neighbor, sigma.get(neighbor)! + sigma.get(current)!);
          predecessors.get(neighbor)!.push(current);
        }
      }
    }

    const delta = new Map<string, number>(ids.map((id) => [id, 0]));
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const predecessor of predecessors.get(current)!) {
        delta.set(
          predecessor,
          delta.get(predecessor)! +
            (sigma.get(predecessor)! / sigma.get(current)!) * (1 + delta.get(current)!),
        );
      }
      if (current !== source) score.set(current, score.get(current)! + delta.get(current)!);
    }
  }

  // Grafo no dirigido: cada camino se cuenta dos veces, una por cada extremo.
  for (const id of ids) score.set(id, score.get(id)! / 2);
  return score;
}

/**
 * Cercania ARMONICA: suma de 1/distancia en vez de 1/suma de distancias.
 *
 * La closeness clasica se indefine en cuanto el grafo tiene dos componentes, y
 * este los tiene (hay conceptos sin conectar todavia). La armonica trata el
 * infinito como cero, que es exactamente lo que significa "no llego".
 */
function harmonicCloseness(
  ids: readonly string[],
  adjacency: Map<string, string[]>,
): Map<string, number> {
  const result = new Map<string, number>();
  for (const source of ids) {
    const distance = new Map<string, number>([[source, 0]]);
    const queue: string[] = [source];
    let head = 0;
    let total = 0;
    while (head < queue.length) {
      const current = queue[head]!;
      head += 1;
      const currentDistance = distance.get(current)!;
      for (const neighbor of adjacency.get(current) ?? []) {
        if (distance.has(neighbor)) continue;
        distance.set(neighbor, currentDistance + 1);
        total += 1 / (currentDistance + 1);
        queue.push(neighbor);
      }
    }
    result.set(source, total);
  }
  return result;
}

/** PageRank sobre el grafo no dirigido, con amortiguacion clasica. */
function pagerank(
  ids: readonly string[],
  adjacency: Map<string, string[]>,
  damping = 0.85,
  iterations = 40,
): Map<string, number> {
  const count = ids.length;
  if (count === 0) return new Map();
  let rank = new Map<string, number>(ids.map((id) => [id, 1 / count]));

  for (let round = 0; round < iterations; round += 1) {
    const next = new Map<string, number>(ids.map((id) => [id, (1 - damping) / count]));
    let sink = 0;
    for (const id of ids) {
      const neighbors = adjacency.get(id) ?? [];
      const share = rank.get(id)!;
      if (neighbors.length === 0) {
        sink += share;
        continue;
      }
      const portion = (damping * share) / neighbors.length;
      for (const neighbor of neighbors) next.set(neighbor, next.get(neighbor)! + portion);
    }
    // Los nodos sin vecinos repartirian su masa en la nada y el vector dejaria de
    // sumar 1: se reparte entre todos, que es la convencion habitual.
    if (sink > 0) {
      const portion = (damping * sink) / count;
      for (const id of ids) next.set(id, next.get(id)! + portion);
    }
    rank = next;
  }
  return rank;
}

/** Cuantos conceptos se apoyan en este, directa o transitivamente. */
function dependentReach(snapshot: GraphSnapshot): Map<string, number> {
  const index = orientedIndex(snapshot, "dependencies");
  const result = new Map<string, number>();
  for (const conceptId of index.keys()) {
    const visited = new Set<string>([conceptId]);
    const queue = [conceptId];
    let head = 0;
    while (head < queue.length) {
      const current = queue[head]!;
      head += 1;
      for (const link of index.get(current)?.up ?? []) {
        if (visited.has(link.conceptId)) continue;
        visited.add(link.conceptId);
        queue.push(link.conceptId);
      }
    }
    result.set(conceptId, visited.size - 1);
  }
  return result;
}

function percentile(sorted: readonly number[], value: number): number {
  if (sorted.length === 0) return 0;
  let below = 0;
  for (const item of sorted) {
    if (item < value) below += 1;
    else break;
  }
  return below / sorted.length;
}

/**
 * Papel estructural de cada concepto, en palabras.
 *
 * Los umbrales son PERCENTILES del grafo actual, no numeros absolutos: un grado de
 * 12 es enorme en un catalogo de 200 conceptos y anecdotico en uno de 20.000, asi
 * que un umbral fijo envejeceria mal en una direccion o en la otra.
 *
 * El orden de las comprobaciones es el orden de la afirmacion mas fuerte:
 * "fundamental" (mucho se apoya en el y el en poco) manda sobre "muy conectado",
 * porque de un cimiento importa antes que sea cimiento que que tenga muchas
 * aristas.
 */
function classify(
  scores: readonly CentralityScores[],
  index: ReturnType<typeof orientedIndex>,
): Map<string, StructuralRole> {
  const degrees = scores.map((item) => item.degree).sort((a, b) => a - b);
  const ranks = scores.map((item) => item.pagerank).sort((a, b) => a - b);
  const bridges = scores.map((item) => item.betweenness).sort((a, b) => a - b);
  const reach = scores.map((item) => item.dependentReach).sort((a, b) => a - b);

  const roles = new Map<string, StructuralRole>();
  for (const item of scores) {
    const dependsOnCount = index.get(item.conceptId)?.down.length ?? 0;
    const degreeRank = percentile(degrees, item.degree);
    const pageRank = percentile(ranks, item.pagerank);
    const bridgeRank = percentile(bridges, item.betweenness);
    const reachRank = percentile(reach, item.dependentReach);

    if (item.degree === 0) {
      roles.set(item.conceptId, "peripheral");
      continue;
    }
    if (reachRank >= 0.8 && dependsOnCount <= 1) {
      roles.set(item.conceptId, "foundational");
      continue;
    }
    // Puente: mucha intermediacion, o lo estudian rutas de varias áreas. La
    // segunda condicion es la que responde "que conceptos unen áreas distintas",
    // y no la contesta ninguna metrica de grafo por si sola: el área no es una
    // propiedad del nodo, esta en las rutas que lo usan.
    if (bridgeRank >= 0.85 || item.domainSpread >= 3) {
      roles.set(item.conceptId, "connector");
      continue;
    }
    if (degreeRank >= 0.8 || pageRank >= 0.85) {
      roles.set(item.conceptId, "hub");
      continue;
    }
    roles.set(item.conceptId, "specialized");
  }
  return roles;
}

/**
 * Tabla de centralidad del grafo entero, memorizada por revision de snapshot.
 *
 * Es la unica puerta: si algun dia hay que precalcularla en una tabla porque el
 * grafo crece, se cambia aqui dentro y ninguna vista se entera.
 */
export function centralityTable(snapshot: GraphSnapshot): CentralityTable {
  const cached = snapshot.memo.centrality;
  if (cached !== undefined) return cached;

  const ids = snapshot.concepts.map((concept) => concept.id);
  const adjacency = new Map<string, string[]>(
    ids.map((id) => [id, [...undirectedNeighbors(snapshot, id, "all")]]),
  );

  const bridge = betweenness(ids, adjacency);
  const close = harmonicCloseness(ids, adjacency);
  const rank = pagerank(ids, adjacency);
  const reach = dependentReach(snapshot);
  const maxBridge = Math.max(1, ...bridge.values());
  const maxRank = Math.max(...rank.values(), Number.EPSILON);

  const scores = ids.map<CentralityScores>((id) => ({
    conceptId: id,
    degree: adjacency.get(id)?.length ?? 0,
    dependentReach: reach.get(id) ?? 0,
    betweenness: Number(((bridge.get(id) ?? 0) / maxBridge).toFixed(4)),
    closeness: Number((close.get(id) ?? 0).toFixed(4)),
    pagerank: Number(((rank.get(id) ?? 0) / maxRank).toFixed(4)),
    domainSpread: new Set(
      (snapshot.usageByConcept.get(id) ?? []).map((use) => use.domain.code),
    ).size,
  }));

  const table: CentralityTable = {
    scores: new Map(scores.map((item) => [item.conceptId, item])),
    roles: classify(scores, orientedIndex(snapshot, "dependencies")),
  };
  snapshot.memo.centrality = table;
  return table;
}
