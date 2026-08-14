import type { LayoutOptions } from "cytoscape";

export type GraphLayoutScope = "global" | "filtered";

export interface RelationLayoutInfluence {
  /** Importancia de la relación para interpretar el conocimiento. */
  semanticWeight: number;
  /** Fuerza relativa que ejerce la relación sobre las coordenadas. */
  layoutWeight: number;
}

/**
 * La importancia editorial no equivale a fuerza física. En especial, comparar
 * dos conceptos es información valiosa pero no prueba que pertenezcan al mismo
 * núcleo topológico.
 */
export const RELATION_LAYOUT_INFLUENCE: Readonly<Record<string, RelationLayoutInfluence>> = {
  requires: { semanticWeight: 1, layoutWeight: 1 },
  required_by: { semanticWeight: 1, layoutWeight: 1 },
  part_of: { semanticWeight: 0.9, layoutWeight: 0.95 },
  implements: { semanticWeight: 0.8, layoutWeight: 0.82 },
  runs_on: { semanticWeight: 0.9, layoutWeight: 0.8 },
  hosts: { semanticWeight: 0.9, layoutWeight: 0.8 },
  encapsulates: { semanticWeight: 0.6, layoutWeight: 0.68 },
  encapsulated_by: { semanticWeight: 0.6, layoutWeight: 0.68 },
  succeeds: { semanticWeight: 0.5, layoutWeight: 0.58 },
  preceded_by: { semanticWeight: 0.5, layoutWeight: 0.58 },
  uses: { semanticWeight: 0.8, layoutWeight: 0.5 },
  exposes: { semanticWeight: 0.5, layoutWeight: 0.4 },
  exposed_by: { semanticWeight: 0.5, layoutWeight: 0.4 },
  produces: { semanticWeight: 0.4, layoutWeight: 0.36 },
  produced_by: { semanticWeight: 0.4, layoutWeight: 0.36 },
  secures: { semanticWeight: 0.4, layoutWeight: 0.34 },
  secured_by: { semanticWeight: 0.4, layoutWeight: 0.34 },
  alternative_to: { semanticWeight: 0.3, layoutWeight: 0.2 },
  compares_with: { semanticWeight: 0.3, layoutWeight: 0.12 },
};

const DEFAULT_INFLUENCE: RelationLayoutInfluence = { semanticWeight: 0.5, layoutWeight: 0.45 };

export function relationLayoutInfluence(type: string): RelationLayoutInfluence {
  return RELATION_LAYOUT_INFLUENCE[type] ?? DEFAULT_INFLUENCE;
}

export function isStructuralForLayout(type: string): boolean {
  return relationLayoutInfluence(type).layoutWeight >= 0.8;
}

export interface GraphLayoutProfile {
  scope: GraphLayoutScope;
  nodeCount: number;
  edgeCount: number;
  averageDegree: number;
  nodeSeparation: number;
  nodeRepulsion: number;
  idealEdgeLength: number;
  gravity: number;
  gravityRange: number;
  iterations: number;
  tilingPadding: number;
  overlapGap: number;
}

export function getGraphLayoutProfile(
  nodeCount: number,
  edgeCount: number,
  scope: GraphLayoutScope,
  separation = 45,
): GraphLayoutProfile {
  const safeNodes = Math.max(1, nodeCount);
  const averageDegree = (2 * edgeCount) / safeNodes;
  const sizeFactor = Math.min(2.4, Math.max(0, Math.log2(safeNodes / 30 + 1)));
  const densityFactor = Math.min(1.8, averageDegree / 5);
  const spacing = separation / 45;

  // Los subconjuntos conservan muy de cerca el ajuste que ya funcionaba. El
  // catálogo completo escala distancia y repulsión con tamaño y grado medio.
  const global = scope === "global";
  return {
    scope,
    nodeCount,
    edgeCount,
    averageDegree,
    nodeSeparation: (global ? 48 + sizeFactor * 15 + densityFactor * 9 : 24 + separation * 1.4) * spacing,
    nodeRepulsion: global
      ? 10_000 + sizeFactor * 8_000 + densityFactor * 6_000 + separation * 180
      : 5_000 + separation * 260,
    idealEdgeLength: global
      ? 105 + sizeFactor * 30 + densityFactor * 18 + separation * 1.2
      : 55 + separation * 2.4,
    gravity: global ? Math.max(0.055, 0.12 - sizeFactor * 0.018 - densityFactor * 0.012) : 0.16,
    gravityRange: global ? 5.5 + sizeFactor * 0.7 : 4.5,
    iterations: Math.round(global ? 2_400 + Math.min(3_000, safeNodes * 5 + edgeCount * 2) : 3_500),
    tilingPadding: (global ? 34 + sizeFactor * 12 : 18 + separation * 0.9) * spacing,
    overlapGap: (global ? 18 + sizeFactor * 5 : 10 + separation * 0.75) * spacing,
  };
}

export function graphLayoutOptions(profile: GraphLayoutProfile): LayoutOptions {
  const global = profile.scope === "global";
  if (global) {
    return {
      name: "klay",
      animate: false,
      fit: false,
      padding: 56,
      nodeDimensionsIncludeLabels: true,
      klay: {
        aspectRatio: 1.55,
        compactComponents: true,
        crossingMinimization: "LAYER_SWEEP",
        cycleBreaking: "GREEDY",
        direction: "DOWN",
        edgeRouting: "ORTHOGONAL",
        edgeSpacingFactor: 0.8,
        inLayerSpacingFactor: 1.25,
        nodeLayering: "NETWORK_SIMPLEX",
        nodePlacement: "BRANDES_KOEPF",
        randomizationSeed: 7,
        separateConnectedComponents: true,
        spacing: Math.round(profile.nodeSeparation),
        thoroughness: 5,
      },
    } as LayoutOptions;
  }
  return {
    name: "fcose",
    quality: "proof",
    animate: false,
    fit: false,
    nodeDimensionsIncludeLabels: true,
    nodeSeparation: profile.nodeSeparation,
    nodeRepulsion: profile.nodeRepulsion,
    // Las relaciones estructurales son cortas y elásticas. Las contextuales se
    // siguen dibujando, pero su mayor longitud y menor elasticidad impiden que
    // cientos de comparaciones o efectos colapsen comunidades distintas.
    idealEdgeLength: profile.idealEdgeLength,
    edgeElasticity: 0.35,
    nestingFactor: 0.1,
    gravity: profile.gravity,
    gravityCompound: 0.7,
    gravityRange: profile.gravityRange,
    numIter: profile.iterations,
    tile: true,
    tilingPaddingHorizontal: profile.tilingPadding,
    tilingPaddingVertical: profile.tilingPadding,
    packComponents: true,
    padding: 56,
    randomize: true,
  } as LayoutOptions;
}
