/**
 * Formas que devuelve la API. Escritas a mano y en paralelo con el backend: no
 * hay generacion desde el OpenAPI para no meter una dependencia de build por
 * cuatro pantallas.
 */

export type EntityStatus =
  | "draft"
  | "in_review"
  | "published"
  | "superseded"
  | "deprecated"
  | "rejected";

export type UserRole = "contributor" | "reviewer" | "admin";

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
}

export interface Domain {
  id: string;
  code: string;
  name: string;
}

export interface ConceptKind {
  code: string;
  label: string;
}

export interface ConceptSummary {
  id: string;
  slug: string;
  name: string;
  aliases: string[];
  summary: string | null;
  status: EntityStatus;
  versionNum: number;
  kind: ConceptKind | null;
}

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

export interface ConceptDetail extends ConceptSummary {
  body: string | null;
  versionId: string;
  createdAt: string;
  createdBy: { id: string; username: string };
  sources: SourceRef[];
  versionCount: number;
  relations: AdjacentRelation[];
}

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
  generic: boolean;
}

export interface GraphNode {
  id: string;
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

export interface DomainGraph {
  domain: { code: string; name: string };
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
