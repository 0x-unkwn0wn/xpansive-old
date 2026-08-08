/**
 * Formas de la capa de analisis del grafo.
 *
 * Todo lo de esta carpeta opera sobre un `GraphSnapshot` en memoria y NO toca la
 * base: `snapshot.ts` es el unico fichero de aqui que sabe que existe Postgres.
 * La separacion no es estetica, compra tres cosas concretas:
 *
 *  1. Los algoritmos se prueban con un snapshot escrito a mano de cinco nodos,
 *     sin base de datos, sin fixtures y con el resultado verificable a ojo.
 *  2. Cada peticion hace UNA consulta de revision en vez de N consultas de
 *     recorrido: nada de N+1 por muy transitivo que sea el analisis.
 *  3. El motor sigue sin conocer el vocabulario. Lo que se recorre no es
 *     "requires", es "los tipos que declaran `inDependencies`".
 *
 * Nada de lo que se calcula aqui se persiste. Es la regla que ordena la fase:
 * dependencias, prerrequisitos, distancia, afinidad y centralidad se DERIVAN del
 * grafo publicado, asi que una columna con cualquiera de ellos seria una copia
 * que se desincroniza. Lo unico que se persistio (0028) es lo que no se puede
 * derivar: que significa cada tipo de relacion.
 */
import type {
  EntityStatus,
  LearningPathConceptRole,
  LearningPathStatus,
  RelationSemanticDirection,
  RelationSemanticGroup,
} from "../db/schema.js";

export type { RelationSemanticDirection, RelationSemanticGroup };

/**
 * Perspectiva del grafo: que tipos de arista se miran a la vez.
 *
 * No es un filtro cosmetico. Un mapa con las dieciocho clases de arista
 * simultaneas no dice nada; con una familia a la vez responde una pregunta. Se
 * derivan de `semantic_group` menos `learning`, que cruza grupos a proposito:
 * ordena el aprendizaje y para eso necesita dependencias y sucesion juntas.
 */
export const GRAPH_PERSPECTIVES = [
  "all",
  "architecture",
  "dependencies",
  "learning",
  "comparisons",
] as const;

export type GraphPerspective = (typeof GRAPH_PERSPECTIVES)[number];

export function isGraphPerspective(value: unknown): value is GraphPerspective {
  return typeof value === "string" && (GRAPH_PERSPECTIVES as readonly string[]).includes(value);
}

/**
 * Que familia de aristas recorre un analisis.
 *
 * `dependencies` es la tecnica (que necesita para funcionar), `learning` la
 * pedagogica (en que orden conviene estudiarlo) y `similarity` la que mide
 * cercania. Son tres preguntas distintas y por eso son tres lentes distintas:
 * mezclarlas es como se acaba con cuatro secciones que muestran lo mismo.
 */
export type LensName = "dependencies" | "learning" | "similarity" | "all";

/** Hacia los fundamentos (`down`) o hacia lo que se apoya en esto (`up`). */
export type LensDirection = "down" | "up";

export interface SnapshotConcept {
  id: string;
  slug: string;
  name: string;
  kind: { code: string; label: string } | null;
  /** `published` o `deprecated`: el snapshot solo carga estado vigente. */
  status: EntityStatus;
  knowledgeSpace: { code: string; name: string };
}

/** Una arista vigente, reducida a lo que el analisis necesita. */
export interface SnapshotEdge {
  id: string;
  sourceId: string;
  targetId: string;
  typeCode: string;
}

/** Un tipo de relacion con su semantica (0028) ya resuelta. */
export interface SnapshotRelationType {
  code: string;
  label: string;
  inverseCode: string | null;
  isSymmetric: boolean;
  group: RelationSemanticGroup;
  direction: RelationSemanticDirection;
  weight: number;
  inDependencies: boolean;
  inLearning: boolean;
  inSimilarity: boolean;
  displayPriority: number;
}

/** El uso de un concepto en un bloque de una ruta publicada o en borrador. */
export interface SnapshotUsage {
  conceptId: string;
  space: { code: string; name: string };
  domain: { code: string; name: string };
  route: { id: string; slug: string; title: string; status: LearningPathStatus };
  block: { id: string; position: number; title: string };
  role: LearningPathConceptRole;
  required: boolean;
}

/**
 * Un salto orientado semanticamente.
 *
 * `via` es el tipo por el que se llego, y se conserva porque es lo que permite
 * explicar el resultado: un prerrequisito sin decir por que lo es obliga al
 * lector a fiarse.
 */
export interface OrientedLink {
  conceptId: string;
  via: string;
  weight: number;
}

export interface OrientedNode {
  down: OrientedLink[];
  up: OrientedLink[];
}

/** Adyacencia ya orientada para una lente concreta. */
export type OrientedIndex = Map<string, OrientedNode>;

/**
 * El grafo publicado en memoria, mas sus indices.
 *
 * `revision` es la huella del estado: mientras no cambie, el snapshot sigue
 * valiendo. Sale de `graph_event.event_seq` (que avanza en cada merge y es densa
 * por construccion) mas la ultima version de ruta, porque las rutas se editan
 * hoy sin pasar por el log de eventos.
 */
export interface GraphSnapshot {
  revision: string;
  builtAt: Date;
  concepts: SnapshotConcept[];
  conceptById: Map<string, SnapshotConcept>;
  conceptBySlug: Map<string, SnapshotConcept>;
  edges: SnapshotEdge[];
  /** Aristas por concepto de origen y por concepto de destino. */
  outgoing: Map<string, SnapshotEdge[]>;
  incoming: Map<string, SnapshotEdge[]>;
  types: Map<string, SnapshotRelationType>;
  usage: SnapshotUsage[];
  usageByConcept: Map<string, SnapshotUsage[]>;
  usageByRoute: Map<string, SnapshotUsage[]>;
  /**
   * Memo de lo caro, por lente. Se rellena la primera vez que alguien lo pide y
   * muere con el snapshot: un snapshot nuevo es por definicion un grafo distinto.
   */
  readonly memo: {
    oriented: Map<LensName, OrientedIndex>;
    centrality?: CentralityTable;
  };
}

export interface CentralityScores {
  conceptId: string;
  /** Aristas incidentes, sin normalizar. */
  degree: number;
  /** Cuantos conceptos dependen de este, directa o transitivamente. */
  dependentReach: number;
  /** Brandes, normalizado a [0, 1] sobre el maximo del grafo. */
  betweenness: number;
  /** Cercania armonica: suma de 1/distancia. Tolera grafos desconectados. */
  closeness: number;
  /** PageRank, normalizado a [0, 1] sobre el maximo del grafo. */
  pagerank: number;
  /** En cuantas áreas distintas lo estudia alguna ruta. */
  domainSpread: number;
}

/**
 * Papel estructural, en palabras.
 *
 * Los nombres matematicos no se le ensenan a nadie: "betweenness 0.42" no
 * significa nada para quien lee sobre TCP. Lo que si significa algo es "conecta
 * áreas distintas", y es lo mismo medido.
 *
 * Son relativos AL GRAFO ACTUAL, por percentiles, no por umbrales absolutos: en
 * un catalogo de 200 conceptos un grado de 12 es mucho y en uno de 20.000 no.
 */
export type StructuralRole =
  | "foundational"
  | "connector"
  | "hub"
  | "specialized"
  | "peripheral";

export interface CentralityTable {
  scores: Map<string, CentralityScores>;
  roles: Map<string, StructuralRole>;
}
