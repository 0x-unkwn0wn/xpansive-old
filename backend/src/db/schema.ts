/**
 * Tipado de la base de datos para Kysely. Escrito a mano y en paralelo con
 * db/migrations/0001_init.sql: si tocas el DDL, toca esto tambien.
 */
import type { ColumnType, Generated } from "kysely";

/** Columna con DEFAULT en SQL: no obligatoria al insertar, siempre presente al leer. */
type Timestamp = ColumnType<Date, string | Date | undefined, string | Date>;

/**
 * Estados de una version. `published` significa VIGENTE (la que apunta *_head),
 * no "lo estuvo alguna vez": para eso esta `superseded`. Ver
 * engine/versionTransition.ts y db/migrations/0002_superseded_status.sql.
 */
export type EntityStatus =
  | "draft"
  | "in_review"
  | "published"
  | "superseded"
  | "deprecated"
  | "rejected";

export type UserRole = "contributor" | "reviewer" | "admin";

export type Cardinality = "one-to-one" | "one-to-many" | "many-to-many";

export type SourceType =
  | "rfc"
  | "book"
  | "official_doc"
  | "paper"
  | "course"
  | "other";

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

export type EntityType = "concept" | "relation" | "learning_path";

export interface DomainTable {
  id: Generated<string>;
  code: string;
  name: string;
  created_at: Generated<Timestamp>;
}

export interface AppUserTable {
  id: Generated<string>;
  username: string;
  email: string;
  role: Generated<UserRole>;
  created_at: Generated<Timestamp>;
}

export interface RelationTypeTable {
  id: Generated<string>;
  /** NULL = tipo generico del motor, compartido por todos los dominios. */
  domain_id: string | null;
  code: string;
  label: string;
  inverse_type_id: string | null;
  is_symmetric: Generated<boolean>;
  is_transitive: Generated<boolean>;
  allow_cycles: Generated<boolean>;
  cardinality: Generated<Cardinality>;
}

export interface ConceptKindTable {
  id: Generated<string>;
  domain_id: string | null;
  code: string;
  label: string;
}

export interface ConceptTable {
  id: Generated<string>;
  domain_id: string;
  /** Fijo de por vida: es la URL publica (/cs/tcp). */
  slug: string;
  created_at: Generated<Timestamp>;
}

export interface ConceptVersionTable {
  id: Generated<string>;
  concept_id: string;
  version_num: number;
  kind_id: string | null;
  name: string;
  aliases: Generated<string[]>;
  summary: string | null;
  body: string | null;
  status: Generated<EntityStatus>;
  created_by: string;
  created_at: Generated<Timestamp>;
}

export interface ConceptHeadTable {
  concept_id: string;
  current_version_id: string;
}

export interface RelationTable {
  id: Generated<string>;
  created_at: Generated<Timestamp>;
}

export interface RelationVersionTable {
  id: Generated<string>;
  relation_id: string;
  version_num: number;
  source_concept_id: string;
  target_concept_id: string;
  relation_type_id: string;
  status: Generated<EntityStatus>;
  created_by: string;
  created_at: Generated<Timestamp>;
}

export interface RelationHeadTable {
  relation_id: string;
  current_version_id: string;
}

export interface SourceTable {
  id: Generated<string>;
  title: string;
  url: string | null;
  citation: string | null;
  source_type: SourceType;
}

export interface EvidenceTable {
  id: Generated<string>;
  source_id: string;
  concept_version_id: string | null;
  relation_version_id: string | null;
  note: string | null;
  created_at: Generated<Timestamp>;
}

export interface LearningPathTable {
  id: Generated<string>;
  domain_id: string;
  created_at: Generated<Timestamp>;
}

export interface LearningPathVersionTable {
  id: Generated<string>;
  path_id: string;
  version_num: number;
  title: string;
  audience: string | null;
  auto_generated: Generated<boolean>;
  status: Generated<Exclude<EntityStatus, "rejected">>;
  created_by: string;
  created_at: Generated<Timestamp>;
}

export interface LearningPathHeadTable {
  path_id: string;
  current_version_id: string;
}

export interface LearningPathNodeTable {
  id: Generated<string>;
  path_version_id: string;
  concept_id: string;
  position: number;
  is_optional: Generated<boolean>;
}

export interface ProposalTable {
  id: Generated<string>;
  author_id: string;
  kind: ProposalKind;
  /** Entrada efimera: nunca se lee como estado vigente. */
  payload: unknown;
  target_concept_id: string | null;
  target_relation_id: string | null;
  target_path_id: string | null;
  status: Generated<ProposalStatus>;
  validation_report: unknown | null;
  created_at: Generated<Timestamp>;
}

export interface ReviewTable {
  id: Generated<string>;
  proposal_id: string;
  reviewer_id: string;
  decision: ReviewDecision;
  comment: string | null;
  created_at: Generated<Timestamp>;
}

export interface GraphEventTable {
  id: Generated<string>;
  domain_id: string;
  /** BIGINT: pg lo devuelve como string salvo que se parsee. Ver db/client.ts. */
  event_seq: number;
  proposal_id: string;
  entity_type: EntityType;
  entity_id: string;
  from_version_id: string | null;
  to_version_id: string;
  occurred_at: Generated<Timestamp>;
}

export interface GraphSnapshotTable {
  id: Generated<string>;
  domain_id: string;
  up_to_event_seq: number;
  created_at: Generated<Timestamp>;
}

export interface SnapshotConceptStateTable {
  snapshot_id: string;
  concept_id: string;
  version_id: string;
}

export interface SnapshotRelationStateTable {
  snapshot_id: string;
  relation_id: string;
  version_id: string;
}

export interface SnapshotPathStateTable {
  snapshot_id: string;
  path_id: string;
  version_id: string;
}

/** Tabla del runner de migraciones (no forma parte del modelo de conocimiento). */
export interface SchemaMigrationTable {
  filename: string;
  checksum: string;
  applied_at: Generated<Timestamp>;
}

export interface Database {
  domain: DomainTable;
  app_user: AppUserTable;
  relation_type: RelationTypeTable;
  concept_kind: ConceptKindTable;
  concept: ConceptTable;
  concept_version: ConceptVersionTable;
  concept_head: ConceptHeadTable;
  relation: RelationTable;
  relation_version: RelationVersionTable;
  relation_head: RelationHeadTable;
  source: SourceTable;
  evidence: EvidenceTable;
  learning_path: LearningPathTable;
  learning_path_version: LearningPathVersionTable;
  learning_path_head: LearningPathHeadTable;
  learning_path_node: LearningPathNodeTable;
  proposal: ProposalTable;
  review: ReviewTable;
  graph_event: GraphEventTable;
  graph_snapshot: GraphSnapshotTable;
  snapshot_concept_state: SnapshotConceptStateTable;
  snapshot_relation_state: SnapshotRelationStateTable;
  snapshot_path_state: SnapshotPathStateTable;
  schema_migration: SchemaMigrationTable;
}
