/**
 * Ensambla lo que la interfaz pinta: analisis derivado de un concepto, de una
 * ruta y del grafo entero.
 *
 * ## La regla que evita la ficha-panel de control
 *
 * Varias de estas secciones se calculan con los mismos datos, y ahi esta el riesgo
 * de acabar con cinco bloques que ensenan los mismos nodos cinco veces. Cada uno
 * responde una pregunta distinta o no se manda:
 *
 *   antes           que hay que saber ANTES (pedagogico, transitivo)
 *   dependencies    de que DEPENDE tecnicamente (directo, jerarquico)
 *   dependents      que se apoya en esto (impacto)
 *   related         a que se PARECE, aunque no se toquen (afinidad)
 *   neighborhood    como se SITUA (grafico, acotado)
 *
 * Cuando "antes" y "dependencies" salen identicos —pasa en cualquier concepto sin
 * profundidad, y son mayoria— se marca `sameAsDependencies` y **el servidor decide
 * que la interfaz solo pinte uno**. Es la misma politica que los permisos de una
 * propuesta: si la regla vive en el cliente, acaba discrepando del servidor.
 *
 * ## Lo que NO viaja aqui, a proposito
 *
 * Las aristas del concepto (`concept.relations`) y sus usos en rutas
 * (`concept.usedIn`) ya los da `GET /concepts/:slug`. Repetirlos aqui seria
 * mandar dos veces lo mismo y arriesgarse a que las dos copias discrepen. Lo que
 * si viaja son los AGREGADOS que hacen falta para situar el concepto y que no se
 * pueden calcular sin el grafo completo.
 */
import type { LearningPathStatus } from "../db/schema.js";
import { affinity, centralityTable, equivalentIds, type AffinityWeights } from "./metrics.js";
import {
  dependencyTree,
  foundationDistance,
  foundationIds,
  neighborhood,
  orientedLinks,
  reach,
  type DependencyNode,
  type Neighborhood,
} from "./traversal.js";
import type {
  CentralityScores,
  GraphPerspective,
  GraphSnapshot,
  SnapshotConcept,
  StructuralRole,
} from "./types.js";

export interface ConceptRef {
  id: string;
  slug: string;
  name: string;
  kind: string | null;
  status: SnapshotConcept["status"];
}

function toRef(concept: SnapshotConcept): ConceptRef {
  return {
    id: concept.id,
    slug: concept.slug,
    name: concept.name,
    kind: concept.kind?.code ?? null,
    status: concept.status,
  };
}

export interface ReachedRef {
  concept: ConceptRef;
  depth: number;
  via: string[];
  weight: number;
}

export interface DependencyRef {
  concept: ConceptRef;
  via: string;
  children: DependencyRef[];
}

function toDependencyRef(node: DependencyNode): DependencyRef {
  return {
    concept: toRef(node.concept),
    via: node.via,
    children: node.children.map(toDependencyRef),
  };
}

export interface ConceptPlacement {
  space: { code: string; name: string };
  /** Área con mas usos. Es una ubicacion principal, no una pertenencia. */
  primaryDomain: { code: string; name: string; routeCount: number } | null;
  domains: Array<{ code: string; name: string; routeCount: number; blockCount: number }>;
  routeCount: number;
  blockCount: number;
  /** Rutas publicadas frente al total: un borrador situa menos. */
  publishedRouteCount: number;
}

export interface StructureSummary extends Omit<CentralityScores, "conceptId"> {
  role: StructuralRole;
  /** Posicion en el catalogo por influencia estructural (1 = la mayor). */
  rank: number;
  totalConcepts: number;
}

export interface ConceptInsight {
  /** Huella del grafo con el que se calculo. Cambia cuando cambia el grafo. */
  revision: string;
  concept: ConceptRef;
  placement: ConceptPlacement;
  foundation: {
    level: number | null;
    isFoundation: boolean;
    nearest: ConceptRef | null;
    reachable: number;
  };
  structure: StructureSummary;
  prerequisites: {
    items: ReachedRef[];
    /** Cuantos hay en total, para poder decir "y N mas" sin mandarlos. */
    total: number;
    maxDepth: number;
    /**
     * Los prerrequisitos coinciden con las dependencias directas. La interfaz
     * pinta uno solo: dos secciones identicas con titulos distintos no informan
     * de dos cosas.
     */
    sameAsDependencies: boolean;
  };
  dependencies: { tree: DependencyRef[]; directCount: number; totalCount: number };
  dependents: { items: ReachedRef[]; total: number; directCount: number };
  related: Array<{ concept: ConceptRef; score: number; factors: Array<{ factor: string; score: number }> }>;
  /** Conceptos declarados equivalentes. Editorial, nunca inferido. */
  equivalents: ConceptRef[];
  neighborhood: Neighborhood;
}

export interface ConceptInsightOptions {
  perspective?: GraphPerspective;
  maxDepth?: number;
  limit?: number;
  affinityWeights?: Partial<AffinityWeights>;
}

export function buildConceptInsight(
  snapshot: GraphSnapshot,
  slug: string,
  options: ConceptInsightOptions = {},
): ConceptInsight | null {
  const concept = snapshot.conceptBySlug.get(slug);
  if (concept === undefined) return null;

  const limit = options.limit;
  const prerequisites = reach(snapshot, concept.id, "learning", "down", {
    ...(options.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {}),
    ...(limit !== undefined ? { limit } : {}),
  });
  // El total se cuenta sin tope para poder decir cuantos quedan fuera. Es el mismo
  // recorrido con el tope al maximo, no una consulta aparte.
  const allPrerequisites = reach(snapshot, concept.id, "learning", "down", {
    maxDepth: options.maxDepth ?? 3,
    limit: 50,
  });
  const dependents = reach(snapshot, concept.id, "learning", "up", {
    ...(options.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {}),
    ...(limit !== undefined ? { limit } : {}),
  });
  const allDependents = reach(snapshot, concept.id, "learning", "up", {
    maxDepth: options.maxDepth ?? 3,
    limit: 50,
  });

  const tree = dependencyTree(snapshot, concept.id);
  const directDependencies = orientedLinks(snapshot, concept.id, "dependencies", "down");
  const countTree = (nodes: readonly DependencyRef[]): number =>
    nodes.reduce((total, node) => total + 1 + countTree(node.children), 0);

  const centrality = centralityTable(snapshot);
  const scores = centrality.scores.get(concept.id);
  const ranking = [...centrality.scores.values()].sort((a, b) => b.pagerank - a.pagerank);
  const rank = ranking.findIndex((item) => item.conceptId === concept.id) + 1;

  const treeRefs = tree.map(toDependencyRef);
  const directPrerequisiteSlugs = new Set(
    allPrerequisites.filter((item) => item.depth === 1).map((item) => item.concept.slug),
  );
  const directDependencySlugs = new Set(
    treeRefs.map((node) => node.concept.slug),
  );
  const sameAsDependencies =
    directDependencySlugs.size > 0 &&
    allPrerequisites.every((item) => item.depth === 1) &&
    directPrerequisiteSlugs.size === directDependencySlugs.size &&
    [...directPrerequisiteSlugs].every((value) => directDependencySlugs.has(value));

  return {
    revision: snapshot.revision,
    concept: toRef(concept),
    placement: buildPlacement(snapshot, concept),
    foundation: (() => {
      const distance = foundationDistance(snapshot, concept.id);
      return {
        level: distance.level,
        isFoundation: distance.isFoundation,
        nearest: distance.nearest === null ? null : toRef(distance.nearest),
        reachable: distance.reachable,
      };
    })(),
    structure: {
      degree: scores?.degree ?? 0,
      dependentReach: scores?.dependentReach ?? 0,
      betweenness: scores?.betweenness ?? 0,
      closeness: scores?.closeness ?? 0,
      pagerank: scores?.pagerank ?? 0,
      domainSpread: scores?.domainSpread ?? 0,
      role: centrality.roles.get(concept.id) ?? "peripheral",
      rank: rank === 0 ? snapshot.concepts.length : rank,
      totalConcepts: snapshot.concepts.length,
    },
    prerequisites: {
      items: prerequisites.map((item) => ({ ...item, concept: toRef(item.concept) })),
      total: allPrerequisites.length,
      maxDepth: allPrerequisites.reduce((deepest, item) => Math.max(deepest, item.depth), 0),
      sameAsDependencies,
    },
    dependencies: {
      tree: treeRefs,
      directCount: directDependencies.length,
      totalCount: countTree(treeRefs),
    },
    dependents: {
      items: dependents.map((item) => ({ ...item, concept: toRef(item.concept) })),
      total: allDependents.length,
      directCount: orientedLinks(snapshot, concept.id, "dependencies", "up").length,
    },
    related: affinity(snapshot, concept.id, {
      ...(options.affinityWeights !== undefined ? { weights: options.affinityWeights } : {}),
    }).map((item) => ({
      concept: toRef(item.concept),
      score: item.score,
      factors: item.factors,
    })),
    equivalents: [...equivalentIds(snapshot, concept.id)]
      .flatMap((id) => {
        const other = snapshot.conceptById.get(id);
        return other === undefined ? [] : [toRef(other)];
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    neighborhood: neighborhood(snapshot, concept.id, {
      ...(options.perspective !== undefined ? { perspective: options.perspective } : {}),
    }),
  };
}

/**
 * Donde vive el concepto dentro de la estructura real: espacio -> área -> ruta.
 *
 * La jerarquia se lee del modelo tal cual es (0014 y 0024): un concepto pertenece
 * a un ESPACIO, y las áreas contienen rutas que lo usan. La ubicacion principal es
 * el área que mas lo estudia, y las demas se listan al lado — nunca se inventa un
 * padre unico, porque el modelo afirma justo lo contrario.
 */
function buildPlacement(snapshot: GraphSnapshot, concept: SnapshotConcept): ConceptPlacement {
  const uses = snapshot.usageByConcept.get(concept.id) ?? [];
  const byDomain = new Map<
    string,
    { code: string; name: string; routes: Set<string>; blocks: Set<string> }
  >();
  for (const use of uses) {
    const entry = byDomain.get(use.domain.code) ?? {
      code: use.domain.code,
      name: use.domain.name,
      routes: new Set<string>(),
      blocks: new Set<string>(),
    };
    entry.routes.add(use.route.id);
    entry.blocks.add(use.block.id);
    byDomain.set(use.domain.code, entry);
  }

  const domains = [...byDomain.values()]
    .map((entry) => ({
      code: entry.code,
      name: entry.name,
      routeCount: entry.routes.size,
      blockCount: entry.blocks.size,
    }))
    // Mas rutas primero y, en empate, mas bloques: "el área que mas lo estudia"
    // es lo que se quiere decir con ubicacion principal. El codigo solo desempata
    // al final, para que el orden sea estable.
    .sort(
      (a, b) =>
        b.routeCount - a.routeCount ||
        b.blockCount - a.blockCount ||
        a.code.localeCompare(b.code),
    );

  const published = new Set(
    uses
      .filter((use) => (use.route.status as LearningPathStatus) === "published")
      .map((use) => use.route.id),
  );

  return {
    space: concept.knowledgeSpace,
    primaryDomain:
      domains[0] === undefined
        ? null
        : { code: domains[0].code, name: domains[0].name, routeCount: domains[0].routeCount },
    domains,
    routeCount: new Set(uses.map((use) => use.route.id)).size,
    blockCount: new Set(uses.map((use) => use.block.id)).size,
    publishedRouteCount: published.size,
  };
}

export interface RouteInsight {
  revision: string;
  route: { id: string; slug: string; title: string };
  placement: {
    space: { code: string; name: string };
    domain: { code: string; name: string };
  };
  /** Conceptos que sostienen la ruta: los mas conectados con el resto de la ruta. */
  coreConcepts: Array<{
    concept: ConceptRef;
    /** Aristas con OTROS conceptos de la misma ruta. */
    internalDegree: number;
    role: StructuralRole;
    blocks: number[];
  }>;
  /**
   * Dependencias de los conceptos de la ruta que la ruta NO abre. Es el aviso
   * util: lo que el lector va a necesitar y aqui no se explica.
   */
  missingPrerequisites: Array<{ concept: ConceptRef; neededBy: ConceptRef[] }>;
  /** Conceptos que se apoyan en lo que ensena la ruta y quedan fuera de ella. */
  nextConcepts: Array<{ concept: ConceptRef; buildsOn: ConceptRef[] }>;
  /** Otras rutas EDITORIALES que comparten conceptos con esta. */
  relatedRoutes: Array<{
    slug: string;
    title: string;
    status: LearningPathStatus;
    domain: { code: string; name: string };
    sharedConcepts: number;
  }>;
  coverage: {
    concepts: number;
    /** Aristas del grafo con los dos extremos dentro de la ruta. */
    internalEdges: number;
    /** Aristas que salen de la ruta hacia el resto del catalogo. */
    outboundEdges: number;
    catalogConcepts: number;
    /** Fraccion del catalogo que toca la ruta, en [0, 1]. */
    share: number;
    foundations: number;
  };
}

/**
 * Analisis derivado de una ruta.
 *
 * **Complementa la ruta, no la sustituye.** La estructura editorial —que bloques
 * hay, en que orden y con que introduccion— la decide una persona y pasa por
 * revision (fase 11). Nada de esto la reordena ni anade conceptos: dice que hay
 * alrededor de lo que la ruta ya eligio.
 */
export function buildRouteInsight(
  snapshot: GraphSnapshot,
  routeSlug: string,
): RouteInsight | null {
  const uses = snapshot.usage.filter((use) => use.route.slug === routeSlug);
  const first = uses[0];
  if (first === undefined) return null;

  const inRoute = new Set(uses.map((use) => use.conceptId));
  const blocksByConcept = new Map<string, number[]>();
  for (const use of uses) {
    const positions = blocksByConcept.get(use.conceptId) ?? [];
    if (!positions.includes(use.block.position)) positions.push(use.block.position);
    blocksByConcept.set(use.conceptId, positions);
  }

  const centrality = centralityTable(snapshot);
  const foundations = foundationIds(snapshot);

  let internalEdges = 0;
  let outboundEdges = 0;
  const internalDegree = new Map<string, number>();
  for (const edge of snapshot.edges) {
    const sourceIn = inRoute.has(edge.sourceId);
    const targetIn = inRoute.has(edge.targetId);
    if (sourceIn && targetIn) {
      internalEdges += 1;
      internalDegree.set(edge.sourceId, (internalDegree.get(edge.sourceId) ?? 0) + 1);
      internalDegree.set(edge.targetId, (internalDegree.get(edge.targetId) ?? 0) + 1);
    } else if (sourceIn || targetIn) {
      outboundEdges += 1;
    }
  }

  const coreConcepts = [...inRoute]
    .flatMap((conceptId) => {
      const concept = snapshot.conceptById.get(conceptId);
      return concept === undefined
        ? []
        : [
            {
              concept: toRef(concept),
              internalDegree: internalDegree.get(conceptId) ?? 0,
              role: centrality.roles.get(conceptId) ?? ("peripheral" as StructuralRole),
              blocks: (blocksByConcept.get(conceptId) ?? []).sort((a, b) => a - b),
            },
          ];
    })
    .sort(
      (a, b) =>
        b.internalDegree - a.internalDegree ||
        (centrality.scores.get(b.concept.id)?.pagerank ?? 0) -
          (centrality.scores.get(a.concept.id)?.pagerank ?? 0) ||
        a.concept.name.localeCompare(b.concept.name),
    )
    .slice(0, 6);

  // Lo que la ruta da por sabido: dependencias directas de sus conceptos que no
  // estan en ninguno de sus bloques.
  const missing = new Map<string, { concept: ConceptRef; neededBy: ConceptRef[] }>();
  const next = new Map<string, { concept: ConceptRef; buildsOn: ConceptRef[] }>();
  for (const conceptId of inRoute) {
    const owner = snapshot.conceptById.get(conceptId);
    if (owner === undefined) continue;
    for (const link of orientedLinks(snapshot, conceptId, "learning", "down")) {
      if (inRoute.has(link.conceptId)) continue;
      const other = snapshot.conceptById.get(link.conceptId);
      if (other === undefined || other.status === "deprecated") continue;
      const entry = missing.get(other.id) ?? { concept: toRef(other), neededBy: [] };
      entry.neededBy.push(toRef(owner));
      missing.set(other.id, entry);
    }
    for (const link of orientedLinks(snapshot, conceptId, "learning", "up")) {
      if (inRoute.has(link.conceptId)) continue;
      const other = snapshot.conceptById.get(link.conceptId);
      if (other === undefined || other.status === "deprecated") continue;
      const entry = next.get(other.id) ?? { concept: toRef(other), buildsOn: [] };
      entry.buildsOn.push(toRef(owner));
      next.set(other.id, entry);
    }
  }

  const relatedRoutes = new Map<
    string,
    RouteInsight["relatedRoutes"][number] & { shared: Set<string> }
  >();
  for (const conceptId of inRoute) {
    for (const use of snapshot.usageByConcept.get(conceptId) ?? []) {
      if (use.route.slug === routeSlug) continue;
      const entry =
        relatedRoutes.get(use.route.slug) ??
        {
          slug: use.route.slug,
          title: use.route.title,
          status: use.route.status,
          domain: use.domain,
          sharedConcepts: 0,
          shared: new Set<string>(),
        };
      entry.shared.add(conceptId);
      entry.sharedConcepts = entry.shared.size;
      relatedRoutes.set(use.route.slug, entry);
    }
  }

  const catalogConcepts = snapshot.concepts.filter(
    (concept) => concept.status !== "deprecated",
  ).length;

  return {
    revision: snapshot.revision,
    route: { id: first.route.id, slug: first.route.slug, title: first.route.title },
    placement: { space: first.space, domain: first.domain },
    coreConcepts,
    missingPrerequisites: [...missing.values()]
      .sort((a, b) => b.neededBy.length - a.neededBy.length || a.concept.name.localeCompare(b.concept.name))
      .slice(0, 8),
    nextConcepts: [...next.values()]
      .sort((a, b) => b.buildsOn.length - a.buildsOn.length || a.concept.name.localeCompare(b.concept.name))
      .slice(0, 8),
    relatedRoutes: [...relatedRoutes.values()]
      .map(({ shared: _shared, ...entry }) => entry)
      .sort((a, b) => b.sharedConcepts - a.sharedConcepts || a.title.localeCompare(b.title))
      .slice(0, 6),
    coverage: {
      concepts: inRoute.size,
      internalEdges,
      outboundEdges,
      catalogConcepts,
      share: catalogConcepts === 0 ? 0 : Number((inRoute.size / catalogConcepts).toFixed(4)),
      foundations: [...inRoute].filter((conceptId) => foundations.has(conceptId)).length,
    },
  };
}

export interface GraphMetricsSummary {
  revision: string;
  totals: { concepts: number; relations: number; foundations: number };
  /** Mas influencia estructural sobre el mapa (PageRank). */
  mostInfluential: Array<{ concept: ConceptRef; role: StructuralRole; pagerank: number; degree: number }>;
  /** Puentes: unen partes del grafo que sin ellos quedarian sueltas. */
  connectors: Array<{ concept: ConceptRef; betweenness: number; domainSpread: number }>;
  /** Suelo del grafo: no dependen de nada y sostienen a otros. */
  foundations: Array<{ concept: ConceptRef; dependentReach: number }>;
  /** Muy especificos: poca conexion y poca presencia en rutas. */
  specialized: Array<{ concept: ConceptRef; degree: number; routeCount: number }>;
}

/** Vista agregada del grafo: responde "que es importante aqui" sin abrir el mapa. */
export function buildGraphMetrics(
  snapshot: GraphSnapshot,
  limit = 8,
): GraphMetricsSummary {
  const centrality = centralityTable(snapshot);
  const foundations = foundationIds(snapshot);
  const live = snapshot.concepts.filter((concept) => concept.status !== "deprecated");
  const size = Math.max(1, Math.min(limit, 25));

  const withScores = live.flatMap((concept) => {
    const scores = centrality.scores.get(concept.id);
    return scores === undefined
      ? []
      : [{ concept, scores, role: centrality.roles.get(concept.id) ?? "peripheral" }];
  });

  return {
    revision: snapshot.revision,
    totals: {
      concepts: live.length,
      relations: snapshot.edges.length,
      foundations: foundations.size,
    },
    mostInfluential: [...withScores]
      .sort((a, b) => b.scores.pagerank - a.scores.pagerank)
      .slice(0, size)
      .map((item) => ({
        concept: toRef(item.concept),
        role: item.role,
        pagerank: item.scores.pagerank,
        degree: item.scores.degree,
      })),
    connectors: [...withScores]
      .sort(
        (a, b) =>
          b.scores.domainSpread - a.scores.domainSpread ||
          b.scores.betweenness - a.scores.betweenness,
      )
      .slice(0, size)
      .map((item) => ({
        concept: toRef(item.concept),
        betweenness: item.scores.betweenness,
        domainSpread: item.scores.domainSpread,
      })),
    foundations: withScores
      .filter((item) => foundations.has(item.concept.id))
      .sort((a, b) => b.scores.dependentReach - a.scores.dependentReach)
      .slice(0, size)
      .map((item) => ({
        concept: toRef(item.concept),
        dependentReach: item.scores.dependentReach,
      })),
    specialized: withScores
      .filter((item) => item.role === "specialized" || item.role === "peripheral")
      .sort((a, b) => a.scores.degree - b.scores.degree)
      .slice(0, size)
      .map((item) => ({
        concept: toRef(item.concept),
        degree: item.scores.degree,
        routeCount: new Set(
          (snapshot.usageByConcept.get(item.concept.id) ?? []).map((use) => use.route.id),
        ).size,
      })),
  };
}
