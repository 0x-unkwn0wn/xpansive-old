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

export interface RelationType {
  id: string;
  code: string;
  label: string;
  inverseCode: string | null;
  isSymmetric: boolean;
  isTransitive: boolean;
  allowCycles: boolean;
  cardinality: "one-to-one" | "one-to-many" | "many-to-many";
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
