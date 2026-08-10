/** Formas generadas desde OpenAPI y extensiones aun no promovidas a schemas. */
import type { components } from "./generated.js";

type ApiSchemas = components["schemas"];

export type EntityStatus =
  | "draft"
  | "in_review"
  | "published"
  | "superseded"
  | "deprecated"
  | "rejected";

export type SourceTypeCode =
  | "rfc"
  | "book"
  | "official_doc"
  | "paper"
  | "course"
  | "other";

export type UserRole = "contributor" | "reviewer" | "admin";

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  bio: string;
}

export interface Domain {
  id: string;
  code: string;
  name: string;
  description: string;
  publishedRouteCount: number;
  draftRouteCount: number;
  conceptCount: number;
  lastUpdatedAt: string | null;
  knowledgeSpace: { code: string; name: string };
}

export interface KnowledgeSpace {
  id: string;
  code: string;
  name: string;
  description: string;
}

export interface SystemStatus {
  status: "operational";
  checkedAt: string;
  api: { status: "operational"; uptimeSeconds: number; startedAt: string };
  database: { status: "operational"; latencyMs: number };
  build: { version: string; commit: string | null; builtAt: string | null; node: string };
  migration: { filename: string; appliedAt: string } | null;
  metrics: { spaces: number; areas: number; concepts: number; relations: number; routes: number; users: number; pendingProposals: number };
  lastGraphEvent: { sequence: number; createdAt: string } | null;
}

export interface AdminAuditEntry {
  id: number;
  actor: string | null;
  action: string;
  outcome: "success" | "rejected" | "failure";
  targetType: string | null;
  targetId: string | null;
  requestId: string;
  ipMasked: string;
  userAgent: string;
  occurredAt: string;
}

export interface ConceptKind {
  id: string;
  code: string;
  label: string;
}

export type ConceptSummary = ApiSchemas["ConceptSummary"];
export interface SearchResult { id: string; slug: string; title: string; summary: string | null; score: number; knowledgeSpace: { code: string; name: string }; areas: Array<{ code: string; name: string }>; contentLocale: "es" | "en"; translationFallback: boolean; }
export interface AdaptivePath { revision: string; target: { id: string; slug: string; name: string }; steps: Array<{ concept: { id: string; slug: string; name: string }; localState: "unknown" | "learning"; reason: { type: "prerequisite" | "target"; requiredByConceptId: string | null } }>; cycles: string[][]; truncated: boolean; }
export interface ResolvedConcept { id: string; slug: string; name: string; knowledgeSpace: { code: string; name: string }; }
export interface TrackedLearningRoute { id: string; slug: string; title: string; domain: { code: string; name: string }; conceptIds: string[]; }

export interface SourceRef {
  id: string;
  title: string;
  url: string | null;
  citation: string | null;
  sourceType: string;
  note: string | null;
}

export interface AdjacentRelation {
  relationId: string;
  direction: "outgoing" | "incoming";
  type: { code: string; label: string; inverseLabel: string | null };
  other: { id: string; slug: string; name: string; status: EntityStatus };
  status: EntityStatus;
}

/**
 * Una ruta que usa este concepto, con el encuadre que le da.
 *
 * Es lo que responde "de que area es esto" ahora que ningun campo lo dice: de
 * las que lo estudian, que pueden ser varias y de dominios distintos.
 */
export interface ConceptUsage {
  domain: { code: string; name: string };
  route: { id: string; slug: string; title: string; status: LearningPathStatus };
  block: { id: string; position: number; title: string };
  role: LearningPathConceptRole;
  context: string;
  required: boolean;
}

export interface ConceptDetail extends ConceptSummary {
  body: string | null;
  versionId: string;
  createdAt: string;
  createdBy: { id: string; username: string };
  sources: SourceRef[];
  versionCount: number;
  relations: AdjacentRelation[];
  usedIn: ConceptUsage[];
  contentLocale?: "es" | "en";
  translationFallback?: boolean;
  /**
   * Estado de la traduccion servida. `manual` y `reviewed` las firma una persona
   * y el worker no las regenera; `needs_review` la genero la maquina y la
   * validacion automatica le encontro algo.
   */
  translationStatus?: TranslationStatus;
}

export type TranslationStatus = "published" | "needs_review" | "manual" | "reviewed";

export interface ConceptTranslationReview {
  slug: string;
  name: string;
  aliases: string[];
  summary: string | null;
  body: string | null;
  status: TranslationStatus;
  qualityFlags: string[];
}

export interface TranslationReviewItem {
  slug: string;
  sourceName: string;
  name: string;
  qualityFlags: string[];
  updatedAt: string;
}

export type LearningPathStatus = "draft" | "published";
export type LearningPathConceptRole = "primary" | "support";

export type LearningPathSummary = ApiSchemas["LearningPathSummary"] & {
  contentLocale?: "es" | "en"; translationFallback?: boolean;
};

export type LearningPathBlockConcept =
  ApiSchemas["LearningPathDetail"]["blocks"][number]["concepts"][number];

export type LearningPathBlock = ApiSchemas["LearningPathDetail"]["blocks"][number];

export interface UserAccount extends User {
  canSignIn: boolean;
  protected: boolean;
  archived: boolean;
}

export type LearningPathDetail = ApiSchemas["LearningPathDetail"] & {
  contentLocale?: "es" | "en"; translationFallback?: boolean;
};

export interface ConceptVersionEntry {
  versionId: string;
  versionNum: number;
  name: string;
  status: EntityStatus;
  kind: ConceptKind | null;
  createdAt: string;
  createdBy: { id: string; username: string };
  isCurrent: boolean;
}

/** Como se agrupa un tipo de relacion en la interfaz. Lo declara el backend (0028). */
export type RelationSemanticGroup =
  | "architecture"
  | "dependency"
  | "effect"
  | "comparison"
  | "sequence"
  | "equivalence"
  | "other";

export type RelationSemanticDirection = "forward" | "backward" | "peer" | "neutral";

export interface RelationType {
  id: string;
  code: string;
  label: string;
  inverseCode: string | null;
  isSymmetric: boolean;
  isTransitive: boolean;
  allowCycles: boolean;
  cardinality: "one-to-one" | "one-to-many" | "many-to-many";
  /**
   * Semantica del tipo. Viene del servidor a proposito: si el frontend tuviera su
   * propia tabla de codigos, la primera discrepancia con la del backend seria
   * invisible. La interfaz pregunta "de que grupo es este tipo", nunca "es
   * requires".
   */
  group: RelationSemanticGroup;
  direction: RelationSemanticDirection;
  weight: number;
  inDependencies: boolean;
  inLearning: boolean;
  inSimilarity: boolean;
  displayPriority: number;
}

/** Perspectivas del grafo: que familia de aristas se mira a la vez. */
export const GRAPH_PERSPECTIVES = [
  "all",
  "architecture",
  "dependencies",
  "learning",
  "comparisons",
] as const;

export type GraphPerspective = (typeof GRAPH_PERSPECTIVES)[number];

export type StructuralRole =
  | "foundational"
  | "connector"
  | "hub"
  | "specialized"
  | "peripheral";

export interface ConceptRef {
  id: string;
  slug: string;
  name: string;
  kind: string | null;
  status: EntityStatus;
}

export interface ReachedConcept {
  concept: ConceptRef;
  depth: number;
  via: string[];
  weight: number;
}

export interface DependencyNode {
  concept: ConceptRef;
  via: string;
  children: DependencyNode[];
}

export interface NeighborhoodView {
  nodes: Array<{
    slug: string;
    name: string;
    kind: string | null;
    status: EntityStatus;
    degree: number;
    hop: number;
  }>;
  edges: Array<{
    id: string;
    sourceSlug: string;
    targetSlug: string;
    type: string;
    label: string;
    emphasis: "primary" | "secondary";
  }>;
  totalNeighbors: number;
  hiddenNeighbors: number;
}

/**
 * Analisis DERIVADO de un concepto: nada de esto esta guardado en ninguna columna.
 *
 * No trae las aristas ni los usos en rutas, que ya vienen en `ConceptDetail`:
 * mandarlos dos veces seria pedir que las dos copias discrepen.
 */
export interface ConceptInsight {
  revision: string;
  concept: ConceptRef;
  placement: {
    space: { code: string; name: string };
    primaryDomain: { code: string; name: string; routeCount: number } | null;
    domains: Array<{ code: string; name: string; routeCount: number; blockCount: number }>;
    routeCount: number;
    blockCount: number;
    publishedRouteCount: number;
  };
  foundation: {
    level: number | null;
    isFoundation: boolean;
    nearest: ConceptRef | null;
    reachable: number;
  };
  structure: {
    role: StructuralRole;
    degree: number;
    dependentReach: number;
    betweenness: number;
    closeness: number;
    pagerank: number;
    domainSpread: number;
    rank: number;
    totalConcepts: number;
  };
  prerequisites: {
    items: ReachedConcept[];
    total: number;
    maxDepth: number;
    /** El servidor ya decidio que las dos secciones dirian lo mismo. Se obedece. */
    sameAsDependencies: boolean;
  };
  dependencies: { tree: DependencyNode[]; directCount: number; totalCount: number };
  dependents: { items: ReachedConcept[]; total: number; directCount: number };
  related: Array<{
    concept: ConceptRef;
    score: number;
    factors: Array<{ factor: string; score: number }>;
  }>;
  equivalents: ConceptRef[];
  neighborhood: NeighborhoodView;
}

/** Analisis derivado de una ruta. Complementa lo editorial; no lo sustituye. */
export interface RouteInsight {
  revision: string;
  route: { id: string; slug: string; title: string };
  placement: {
    space: { code: string; name: string };
    domain: { code: string; name: string };
  };
  coreConcepts: Array<{
    concept: ConceptRef;
    internalDegree: number;
    role: StructuralRole;
    blocks: number[];
  }>;
  missingPrerequisites: Array<{ concept: ConceptRef; neededBy: ConceptRef[] }>;
  nextConcepts: Array<{ concept: ConceptRef; buildsOn: ConceptRef[] }>;
  relatedRoutes: Array<{
    slug: string;
    title: string;
    status: LearningPathStatus;
    domain: { code: string; name: string };
    sharedConcepts: number;
  }>;
  coverage: {
    concepts: number;
    internalEdges: number;
    outboundEdges: number;
    catalogConcepts: number;
    share: number;
    foundations: number;
  };
}

/**
 * Caminos derivados entre dos conceptos.
 *
 * `origin: "derived"` viaja en la respuesta para que nunca se lea como una ruta de
 * aprendizaje: una ruta la firma una persona y pasa por revision, esto lo calcula
 * el grafo.
 */
export interface DerivedPaths {
  revision: string;
  origin: "derived";
  from: { slug: string; name: string };
  to: { slug: string; name: string };
  items: Array<{
    length: number;
    weight: number;
    concepts: Array<{ slug: string; name: string; status: EntityStatus }>;
    steps: Array<{ from: string; to: string; via: string }>;
  }>;
}

export interface GraphNode {
  id: string;
  /** Identidad del nodo, y unica en todo el grafo. */
  slug: string;
  name: string;
  kind: string | null;
  status: EntityStatus;
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  label: string;
}

/** El grafo entero. Uno solo, porque el catalogo tambien lo es. */
export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphEventEntry {
  eventSeq: number;
  entityType: "concept" | "relation" | "learning_path";
  entityId: string;
  fromVersionId: string | null;
  toVersionId: string;
  occurredAt: string;
  proposalId: string;
  proposalKind: string;
  author: string;
  conceptSlug: string | null;
  /** Trio legible de la arista ("tcp requires ip"), o null si no es de relacion. */
  relationLabel: string | null;
  isCreation: boolean;
}

export interface Paged<T> {
  total: number;
  items: T[];
}

// ============================================================
// Propuestas
// ============================================================

export type ProposalKind =
  | "create_concept"
  | "edit_concept"
  | "deprecate_concept"
  | "create_relation"
  | "edit_relation"
  | "deprecate_relation"
  | "create_path"
  | "edit_path";

export type ProposalStatus =
  | "open"
  | "validating"
  | "changes_requested"
  | "approved"
  | "rejected"
  | "merged";

export type ReviewDecision = "approve" | "request_changes" | "reject";

export type Severity = "error" | "warning";

export type Violation = ApiSchemas["ValidationReport"]["violations"][number];

export type ValidationReport = ApiSchemas["ValidationReport"];

export type Review = ApiSchemas["Proposal"]["reviews"][number];

export type Proposal = ApiSchemas["Proposal"];

export interface MergeOutcome {
  entityType: "concept" | "relation" | "learning_path";
  entityId: string;
  label: string;
  versionNum: number;
  status: EntityStatus;
  /** Posicion de este merge en la historia del grafo. */
  eventSeq: number;
  relation?: { sourceSlug: string; relationType: string; targetSlug: string };
  concept?: { slug: string };
}

export type RelationSummary = ApiSchemas["RelationSummary"];
