/**
 * Fixtures de los tests del motor.
 *
 * A proposito NO usan el dominio "cs": el motor no debe saber que existe TCP, y
 * un test que dependiera del contenido sembrado se rompería al editar el seed.
 * Se monta un dominio "test" minimo con lo justo para ejercitar identidad,
 * version, clasificacion y evidencia.
 */
import { sql } from "kysely";
import { db } from "../../src/db/client.js";
import type { EntityStatus, UserRole } from "../../src/db/schema.js";
import { appendGraphEvent } from "../../src/engine/graphEvent.js";
import type { CurrentUser } from "../../src/engine/users.js";

/** Orden seguro para TRUNCATE ... CASCADE. */
const MODEL_TABLES = [
  "snapshot_path_state",
  "snapshot_relation_state",
  "snapshot_concept_state",
  "graph_snapshot",
  "graph_event",
  "review",
  "proposal",
  "learning_path_node",
  "learning_path_head",
  "learning_path_version",
  "learning_path",
  "evidence",
  "source",
  "relation_head",
  "relation_version",
  "relation",
  "concept_head",
  "concept_version",
  "concept",
  "concept_kind",
  "relation_type",
  "app_user",
  "domain",
] as const;

export interface Fixtures {
  domainId: string;
  domainCode: string;
  /** Dominio ajeno, para probar la coherencia entre dominios. */
  otherDomainId: string;
  otherDomainCode: string;
  users: {
    author: CurrentUser;
    otherAuthor: CurrentUser;
    reviewer: CurrentUser;
    admin: CurrentUser;
  };
  kinds: { generic: string; widget: string; foreign: string };
  /**
   * Tipos de relacion: uno del dominio con inversa, uno generico del motor, y
   * uno de otro dominio para comprobar que no se cuela.
   */
  relationTypes: {
    /** aciclico, many-to-many, con inversa */
    dependsOn: string;
    isDependencyOf: string;
    /** simetrico y admite ciclos */
    relatesTo: string;
    /** one-to-one, para la regla de cardinalidad */
    supersedes: string;
    /** de otro dominio */
    foreign: string;
  };
  sourceId: string;
}

export async function resetDatabase(): Promise<void> {
  await sql
    .raw(`TRUNCATE TABLE ${MODEL_TABLES.join(", ")} RESTART IDENTITY CASCADE`)
    .execute(db);
}

async function createUser(username: string, role: UserRole): Promise<CurrentUser> {
  return db
    .insertInto("app_user")
    .values({ username, email: `${username}@test.local`, role })
    .returning(["id", "username", "email", "role"])
    .executeTakeFirstOrThrow();
}

export async function setupFixtures(): Promise<Fixtures> {
  await resetDatabase();

  const domain = await db
    .insertInto("domain")
    .values({ code: "test", name: "Dominio de prueba" })
    .returning("id")
    .executeTakeFirstOrThrow();

  const other = await db
    .insertInto("domain")
    .values({ code: "otro", name: "Otro dominio" })
    .returning("id")
    .executeTakeFirstOrThrow();

  const [author, otherAuthor, reviewer, admin] = await Promise.all([
    createUser("autor", "contributor"),
    createUser("otro_autor", "contributor"),
    createUser("revisor", "reviewer"),
    createUser("jefa", "admin"),
  ]);

  // Generica del motor (domain_id NULL), propia del dominio, y una de otro
  // dominio para comprobar que no se cuela.
  const generic = await db
    .insertInto("concept_kind")
    .values({ domain_id: null, code: "abstract_concept", label: "Concepto abstracto" })
    .returning("id")
    .executeTakeFirstOrThrow();

  const widget = await db
    .insertInto("concept_kind")
    .values({ domain_id: domain.id, code: "widget", label: "Widget" })
    .returning("id")
    .executeTakeFirstOrThrow();

  const foreign = await db
    .insertInto("concept_kind")
    .values({ domain_id: other.id, code: "ajeno", label: "Clasificacion ajena" })
    .returning("id")
    .executeTakeFirstOrThrow();

  // depends_on <-> is_dependency_of como par inverso mutuo. Se insertan sin
  // inversa y se enlazan despues: el trigger check_inverse_consistency exige que
  // el enlace sea mutuo, y no puede serlo mientras la otra fila no exista.
  const dependsOn = await db
    .insertInto("relation_type")
    .values({
      domain_id: domain.id,
      code: "depends_on",
      label: "Depende de",
      is_transitive: true,
      allow_cycles: false,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const isDependencyOf = await db
    .insertInto("relation_type")
    .values({
      domain_id: domain.id,
      code: "is_dependency_of",
      label: "Es dependencia de",
      is_transitive: true,
      allow_cycles: false,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await db
    .updateTable("relation_type")
    .set({ inverse_type_id: isDependencyOf.id })
    .where("id", "=", dependsOn.id)
    .execute();
  await db
    .updateTable("relation_type")
    .set({ inverse_type_id: dependsOn.id })
    .where("id", "=", isDependencyOf.id)
    .execute();

  const relatesTo = await db
    .insertInto("relation_type")
    .values({
      domain_id: null,
      code: "relates_to",
      label: "Se relaciona con",
      is_symmetric: true,
      allow_cycles: true,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const supersedes = await db
    .insertInto("relation_type")
    .values({
      domain_id: domain.id,
      code: "supersedes",
      label: "Sustituye a",
      allow_cycles: false,
      cardinality: "one-to-one",
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const foreignType = await db
    .insertInto("relation_type")
    .values({ domain_id: other.id, code: "tipo_ajeno", label: "Tipo ajeno" })
    .returning("id")
    .executeTakeFirstOrThrow();

  const source = await db
    .insertInto("source")
    .values({
      title: "Fuente de prueba",
      url: "https://example.test/spec",
      citation: null,
      source_type: "other",
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  return {
    domainId: domain.id,
    domainCode: "test",
    otherDomainId: other.id,
    otherDomainCode: "otro",
    users: {
      author: author!,
      otherAuthor: otherAuthor!,
      reviewer: reviewer!,
      admin: admin!,
    },
    kinds: { generic: generic.id, widget: widget.id, foreign: foreign.id },
    relationTypes: {
      dependsOn: dependsOn.id,
      isDependencyOf: isDependencyOf.id,
      relatesTo: relatesTo.id,
      supersedes: supersedes.id,
      foreign: foreignType.id,
    },
    sourceId: source.id,
  };
}

export interface PublishConceptOptions {
  slug: string;
  name?: string;
  kindId?: string;
  aliases?: string[];
  summary?: string;
  status?: EntityStatus;
  domainId?: string;
  withEvidenceFrom?: string;
}

/**
 * Publica un concepto directamente, sin pasar por el flujo de propuestas.
 *
 * Es para montar el estado previo de un test, no para probar el flujo: escribe
 * las mismas filas que dejaria un merge (propuesta merged, version, head y
 * evento) para que el estado sea indistinguible del real.
 */
export async function publishConcept(
  fixtures: Fixtures,
  options: PublishConceptOptions,
): Promise<{ conceptId: string; versionId: string }> {
  const domainId = options.domainId ?? fixtures.domainId;
  const authorId = fixtures.users.author.id;

  const concept = await db
    .insertInto("concept")
    .values({ domain_id: domainId, slug: options.slug })
    .returning("id")
    .executeTakeFirstOrThrow();

  const proposal = await db
    .insertInto("proposal")
    .values({
      author_id: authorId,
      kind: "create_concept",
      payload: JSON.stringify({ origin: "fixture", slug: options.slug }),
      target_concept_id: concept.id,
      status: "merged",
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const version = await db
    .insertInto("concept_version")
    .values({
      concept_id: concept.id,
      version_num: 1,
      kind_id: options.kindId ?? fixtures.kinds.generic,
      name: options.name ?? options.slug.toUpperCase(),
      aliases: options.aliases ?? [],
      summary: options.summary ?? "Resumen de fixture.",
      body: null,
      status: options.status ?? "published",
      created_by: authorId,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await db
    .insertInto("concept_head")
    .values({ concept_id: concept.id, current_version_id: version.id })
    .execute();

  if (options.withEvidenceFrom !== undefined) {
    await db
      .insertInto("evidence")
      .values({
        source_id: options.withEvidenceFrom,
        concept_version_id: version.id,
        relation_version_id: null,
        note: null,
      })
      .execute();
  }

  await db.transaction().execute((trx) =>
    appendGraphEvent(trx, {
      domainId,
      proposalId: proposal.id,
      entityType: "concept",
      entityId: concept.id,
      fromVersionId: null,
      toVersionId: version.id,
    }),
  );

  return { conceptId: concept.id, versionId: version.id };
}

/** Payload minimo valido para create_concept, con los campos que se quieran pisar. */
export function createPayload(
  fixtures: Fixtures,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    domain: fixtures.domainCode,
    slug: "concepto-nuevo",
    name: "Concepto nuevo",
    kind: "widget",
    summary: "Resumen suficientemente largo para pasar el parseo de entrada.",
    ...overrides,
  };
}

export interface PublishRelationOptions {
  sourceSlug: string;
  targetSlug: string;
  /** Codigo del tipo; por defecto "depends_on". */
  typeCode?: string;
  status?: EntityStatus;
  withEvidenceFrom?: string;
}

/**
 * Publica una relacion directamente, sin pasar por el flujo de propuestas.
 *
 * Para montar el estado previo de un test, no para probar el flujo: escribe las
 * mismas filas que dejaria un merge, de modo que el estado sea indistinguible.
 */
export async function publishRelation(
  fixtures: Fixtures,
  options: PublishRelationOptions,
): Promise<{ relationId: string; versionId: string }> {
  const authorId = fixtures.users.author.id;

  const [source, target, type] = await Promise.all([
    db
      .selectFrom("concept")
      .select("id")
      .where("domain_id", "=", fixtures.domainId)
      .where("slug", "=", options.sourceSlug)
      .executeTakeFirstOrThrow(),
    db
      .selectFrom("concept")
      .select("id")
      .where("domain_id", "=", fixtures.domainId)
      .where("slug", "=", options.targetSlug)
      .executeTakeFirstOrThrow(),
    db
      .selectFrom("relation_type")
      .select("id")
      .where("code", "=", options.typeCode ?? "depends_on")
      .executeTakeFirstOrThrow(),
  ]);

  const relation = await db
    .insertInto("relation")
    .defaultValues()
    .returning("id")
    .executeTakeFirstOrThrow();

  const proposal = await db
    .insertInto("proposal")
    .values({
      author_id: authorId,
      kind: "create_relation",
      payload: JSON.stringify({ origin: "fixture" }),
      target_relation_id: relation.id,
      status: "merged",
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const version = await db
    .insertInto("relation_version")
    .values({
      relation_id: relation.id,
      version_num: 1,
      source_concept_id: source.id,
      target_concept_id: target.id,
      relation_type_id: type.id,
      status: options.status ?? "published",
      created_by: authorId,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  await db
    .insertInto("relation_head")
    .values({ relation_id: relation.id, current_version_id: version.id })
    .execute();

  if (options.withEvidenceFrom !== undefined) {
    await db
      .insertInto("evidence")
      .values({
        source_id: options.withEvidenceFrom,
        concept_version_id: null,
        relation_version_id: version.id,
        note: null,
      })
      .execute();
  }

  await db.transaction().execute((trx) =>
    appendGraphEvent(trx, {
      domainId: fixtures.domainId,
      proposalId: proposal.id,
      entityType: "relation",
      entityId: relation.id,
      fromVersionId: null,
      toVersionId: version.id,
    }),
  );

  return { relationId: relation.id, versionId: version.id };
}
