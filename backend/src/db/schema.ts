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

export type LearningPathStatus = "draft" | "published";
export type LearningPathDifficulty = "beginner" | "intermediate" | "advanced";
export type LearningPathType =
  | "fundamentals"
  | "main"
  | "specialized"
  | "cross-cutting"
  | "practical-architectural";
export type LearningPathConceptRole = "primary" | "support";
export type LearningPathProficiency = "awareness" | "understanding" | "application" | "mastery";
export type LearningPathAlternativeRelationship = "substitutable" | "complementary";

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
/**
 * `published` significa «generada automaticamente y sin hallazgos»: es la que se
 * sirve. `manual` y `reviewed` las firma una persona y el worker no las pisa.
 * No hay estado `failed` aqui a proposito: cuando el proveedor falla no se
 * escribe contenido, asi que el fallo vive en `translation_job.status`.
 */
export type TranslationStatus = "published" | "needs_review" | "manual" | "reviewed";
export type TranslationJobStatus = "pending" | "processing" | "completed" | "failed";

/** Ambito de una entrada de glosario o de memoria: global, de espacio o de dominio. */
export type TranslationScopeType = "global" | "space" | "domain";
/** `protected` no se traduce nunca; `term` es una preferencia terminologica. */
export type GlossaryEntryKind = "term" | "protected";

export interface DomainTable {
  id: Generated<string>;
  code: string;
  name: string;
  description: Generated<string>;
  knowledge_space_id: Generated<string>;
  created_at: Generated<Timestamp>;
}

export interface KnowledgeSpaceTable {
  id: Generated<string>;
  code: string;
  name: string;
  description: Generated<string>;
  created_at: Generated<Timestamp>;
}

export interface AppUserTable {
  id: Generated<string>;
  username: string;
  email: string;
  role: Generated<UserRole>;
  bio: Generated<string>;
  is_protected: Generated<boolean>;
  archived_at: Timestamp | null;
  /** NULL = la cuenta existe y firma versiones, pero no puede iniciar sesion. */
  password_hash: string | null;
  password_updated_at: Timestamp | null;
  created_at: Generated<Timestamp>;
}

/** Sesion abierta. Se guarda el hash del token, nunca el token. */
export interface UserSessionTable {
  id: Generated<string>;
  user_id: string;
  token_hash: string;
  /**
   * Las tres sin `Generated`, aunque dos tengan DEFAULT: `Generated<T>` es
   * `ColumnType<T, T | undefined, T>`, y anidarlo sobre `Timestamp` — que ya es
   * un `ColumnType` — deja el tipo de actualizacion sin desenvolver, asi que la
   * columna no se puede escribir. `Timestamp` a secas ya admite omitirla al
   * insertar, que era lo unico que aportaba `Generated` aqui.
   */
  created_at: Timestamp;
  last_seen_at: Timestamp;
  expires_at: Timestamp;
}

/** Token personal para clientes no-browser. Solo se persiste su SHA-256. */
export interface PersonalApiTokenTable {
  id: Generated<string>;
  user_id: string;
  name: string;
  token_hash: string;
  created_at: Generated<Timestamp>;
  last_used_at: Timestamp | null;
  expires_at: Timestamp | null;
  revoked_at: Timestamp | null;
}

/**
 * Como se agrupa un tipo de relacion en la interfaz (0028). No es decoracion: es
 * lo que permite que una ficha muestre "Arquitectura" y "Dependencias" en vez de
 * dieciocho verbos en fila.
 */
/** Extensible semantic category declared by an ontology, never a core enum. */
export type RelationSemanticGroup = string;

/**
 * Hacia donde apunta la PROFUNDIDAD de la afirmacion, no la arista.
 *
 * `forward` = el origen se apoya en el destino ("docker runs_on kernel").
 * `backward` = al reves, que es lo que dicen las inversas ("kernel hosts docker").
 * `peer` = ninguno es mas fundamental (los simetricos).
 *
 * Es la columna que hace correcto el recorrido: solo se materializa una direccion
 * de cada par, asi que sin ella habria que deducirla del sufijo del codigo.
 */
export type RelationSemanticDirection = "forward" | "backward" | "peer" | "neutral";

/**
 * Vocabulario de aristas. Desde la 0014 no hay tipos propios de un dominio: una
 * arista une dos conceptos globales, asi que un tipo que solo valiera "dentro de
 * cs" no tendria donde aplicarse.
 *
 * Desde la 0028 cada tipo declara ademas su semantica (grupo, direccion, peso y
 * en que analisis participa). Vive aqui y no en el codigo del motor porque el
 * motor no debe conocer el vocabulario, y porque no es derivable del grafo: es
 * una decision editorial sobre lo que significa cada verbo.
 */
export interface RelationTypeTable {
  id: Generated<string>;
  code: string;
  label: string;
  knowledge_space_id: Generated<string>;
  description: Generated<string>;
  active: Generated<boolean>;
  inverse_type_id: string | null;
  is_symmetric: Generated<boolean>;
  is_transitive: Generated<boolean>;
  allow_cycles: Generated<boolean>;
  cardinality: Generated<Cardinality>;
  semantic_group: Generated<RelationSemanticGroup>;
  semantic_direction: Generated<RelationSemanticDirection>;
  /** Peso en distancias y afinidad, en (0, 1]. */
  traversal_weight: Generated<number>;
  /** Afirma una dependencia tecnica/estructural. */
  in_dependencies: Generated<boolean>;
  /** Debe ordenar el aprendizaje: prerrequisitos y progresion. */
  in_learning: Generated<boolean>;
  /** Cuenta al medir afinidad entre conceptos. */
  in_similarity: Generated<boolean>;
  /** Orden de importancia visual; menor va antes. */
  display_priority: Generated<number>;
}

/** Clasificacion de conceptos. Global desde la 0014, por el mismo motivo. */
export interface ConceptKindTable {
  id: Generated<string>;
  code: string;
  label: string;
}

/**
 * Identidad de un concepto. Pertenece a un espacio de conocimiento (0024), no
 * a un área: TCP es el mismo registro para todas las rutas de Computer Science.
 */
export interface ConceptTable {
  id: Generated<string>;
  /** Fijo de por vida y unico globalmente: es la URL publica (/conceptos/tcp). */
  slug: string;
  knowledge_space_id: Generated<string>;
  created_at: Generated<Timestamp>;
}

/**
 * De que dominio salio cada concepto antes de la 0014. Historico: nadie lo
 * consulta en caliente. Existe porque el ALTER borraba el unico sitio donde
 * constaba, y esa informacion es la que haria falta para dar marcha atras o para
 * construir algun dia una pertenencia multiple de verdad.
 */
export interface ConceptDomainLegacyTable {
  concept_id: string;
  domain_id: string;
  slug: string;
  migrated_at: Generated<Timestamp>;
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
  /** SHA-256 del Markdown externo; body solo permanece como compatibilidad. */
  content_hash: Generated<string | null>;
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
  slug: string;
  created_at: Generated<Timestamp>;
}

export interface ConceptVersionTranslationTable {
  concept_version_id: string; locale: string; name: string; aliases: string[];
  summary: string | null; body: string | null; status: TranslationStatus;
  source_hash: string; translated_by: string; manually_edited: boolean;
  manual_fields: Generated<string[]>;
  quality_flags: Generated<string[]>;
  created_at: Generated<Timestamp>; updated_at: Timestamp;
}

export interface ContentBlobTable {
  hash: string;
  storage_key: string;
  media_type: "text/markdown";
  byte_size: number;
  storage_backend: "filesystem";
  created_at: Generated<Timestamp>;
}

export interface LearningPathVersionTable {
  id: Generated<string>;
  path_id: string;
  version_num: number;
  title: string;
  description: string;
  difficulty: Generated<LearningPathDifficulty>;
  path_type: Generated<LearningPathType>;
  estimated_minutes: Generated<number>;
  prerequisites: Generated<string[]>;
  learning_outcome: Generated<string>;
  selection_priority: Generated<number>;
  goal_codes: Generated<string[]>;
  status: LearningPathStatus | "superseded";
  created_by: string;
  created_at: Generated<Timestamp>;
}

export interface LearningPathHeadTable {
  path_id: string;
  current_version_id: string;
}

export interface LearningPathPrerequisiteTable { path_version_id: string; concept_id: string; required: Generated<boolean>; }
export interface LearningPathObjectiveTable { id: Generated<string>; path_version_id: string; code: string; title: string; description: Generated<string>; position: number; }
export interface LearningPathObjectiveConceptTable { objective_id: string; concept_id: string; }
export interface LearningPathOutcomeTable { path_version_id: string; concept_id: string; proficiency: LearningPathProficiency; }
export interface LearningPathAlternativeTable { path_version_id: string; alternative_path_id: string; relationship: LearningPathAlternativeRelationship; goal_codes: Generated<string[]>; rationale: Generated<string>; }
export interface LearningPathEdgeTable { id: Generated<string>; path_version_id: string; source_item_id: string; target_item_id: string; kind: "sequence" | "prerequisite" | "alternative"; required: Generated<boolean>; label: Generated<string>; }

export interface LearningPathBlockTable {
  id: Generated<string>;
  path_version_id: string;
  position: number;
  title: string;
  /** Texto editorial breve: por que toca abrir estos conceptos ahora. */
  intro: string;
}

/**
 * El USO de un concepto dentro de un bloque.
 *
 * Desde la 0014 es la unica capa donde puede diferir algo entre dos rutas que
 * comparten concepto: el contenido estable vive en `concept_version` y es el
 * mismo para todas. `context` responde "por que este concepto en esta ruta".
 */
export interface LearningPathBlockConceptTable {
  id: Generated<string>;
  learning_path_block_id: string;
  concept_id: string;
  role: LearningPathConceptRole;
  position: Generated<number>;
  context: Generated<string>;
  required: Generated<boolean>;
}

export interface LearningPathVersionTranslationTable {
  path_version_id: string; locale: string; title: string; description: string;
  prerequisites: string[]; learning_outcome: string; status: TranslationStatus;
  source_hash: string; translated_by: string; manually_edited: boolean;
  manual_fields: Generated<string[]>;
  quality_flags: Generated<string[]>;
  created_at: Generated<Timestamp>; updated_at: Timestamp;
}
export interface LearningPathBlockTranslationTable { block_id: string; locale: string; title: string; intro: string; }
export interface LearningPathBlockConceptTranslationTable { block_concept_id: string; locale: string; context: string; }
export interface TranslationJobTable {
  id: Generated<string>; target_type: "concept" | "learning_path"; target_version_id: string;
  source_locale: string; target_locale: string; status: Generated<TranslationJobStatus>;
  attempts: Generated<number>; available_at: Timestamp; last_error: string | null;
  provider: string | null; model: string | null;
  input_tokens: number | null; output_tokens: number | null; duration_ms: number | null;
  finished_at: Timestamp | null;
  created_at: Generated<Timestamp>; updated_at: Timestamp;
}
export interface TranslationGlossaryTable {
  id: Generated<string>;
  source_locale: string; target_locale: string; source_text: string; target_text: string;
  scope_type: Generated<TranslationScopeType>; scope_id: string | null;
  kind: Generated<GlossaryEntryKind>; note: string | null;
  updated_by: string | null; updated_at: Timestamp;
}
export interface TranslationMemoryTable {
  id: Generated<string>;
  source_locale: string; target_locale: string; field: string;
  source_text: string; target_text: string; source_hash: string;
  scope_type: Generated<TranslationScopeType>; scope_id: string | null;
  status: Generated<"manual" | "reviewed">;
  created_by: string | null;
  created_at: Generated<Timestamp>; updated_at: Timestamp;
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
  base_version_id: string | null;
  /** Locale de contenido que la propuesta modifica; independiente de la UI. */
  content_locale: Generated<"es" | "en">;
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

/**
 * Log de merges. Global desde la 0014: al no tener dominio los conceptos, un
 * merge no tiene un dominio en el que anotarse, asi que `event_seq` es una
 * unica secuencia densa para todo el grafo.
 */
export interface GraphEventTable {
  id: Generated<string>;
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

/** Tabla del runner de migraciones (no forma parte del modelo de conocimiento). */
export interface SchemaMigrationTable {
  filename: string;
  checksum: string;
  applied_at: Generated<Timestamp>;
}

export interface AdminAuditLogTable {
  id: Generated<number>;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  outcome: "success" | "rejected" | "failure";
  target_type: string | null;
  target_id: string | null;
  request_id: string;
  ip_masked: string;
  user_agent: string;
  occurred_at: Generated<Timestamp>;
}

export interface Database {
  admin_audit_log: AdminAuditLogTable;
  knowledge_space: KnowledgeSpaceTable;
  domain: DomainTable;
  app_user: AppUserTable;
  user_session: UserSessionTable;
  personal_api_token: PersonalApiTokenTable;
  relation_type: RelationTypeTable;
  concept_kind: ConceptKindTable;
  concept: ConceptTable;
  concept_domain_legacy: ConceptDomainLegacyTable;
  concept_version: ConceptVersionTable;
  concept_version_translation: ConceptVersionTranslationTable;
  content_blob: ContentBlobTable;
  concept_head: ConceptHeadTable;
  relation: RelationTable;
  relation_version: RelationVersionTable;
  relation_head: RelationHeadTable;
  source: SourceTable;
  evidence: EvidenceTable;
  learning_path: LearningPathTable;
  learning_path_version: LearningPathVersionTable;
  learning_path_head: LearningPathHeadTable;
  learning_path_prerequisite: LearningPathPrerequisiteTable;
  learning_path_objective: LearningPathObjectiveTable;
  learning_path_objective_concept: LearningPathObjectiveConceptTable;
  learning_path_outcome: LearningPathOutcomeTable;
  learning_path_alternative: LearningPathAlternativeTable;
  learning_path_edge: LearningPathEdgeTable;
  learning_path_block: LearningPathBlockTable;
  learning_path_block_concept: LearningPathBlockConceptTable;
  learning_path_version_translation: LearningPathVersionTranslationTable;
  learning_path_block_translation: LearningPathBlockTranslationTable;
  learning_path_block_concept_translation: LearningPathBlockConceptTranslationTable;
  translation_job: TranslationJobTable;
  translation_glossary: TranslationGlossaryTable;
  translation_memory: TranslationMemoryTable;
  proposal: ProposalTable;
  review: ReviewTable;
  graph_event: GraphEventTable;
  graph_snapshot: GraphSnapshotTable;
  snapshot_concept_state: SnapshotConceptStateTable;
  snapshot_relation_state: SnapshotRelationStateTable;
  schema_migration: SchemaMigrationTable;
}
