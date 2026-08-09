/**
 * Fixtures de los tests del motor.
 *
 * A proposito NO usan el dominio "cs": el motor no debe saber que existe TCP, y
 * un test que dependiera del contenido sembrado se romperia al editar el seed.
 * Se monta lo justo para ejercitar identidad, version, clasificacion y evidencia.
 *
 * Desde la 0014 los conceptos que publica `publishConcept` no pertenecen a
 * ningun dominio. Los dos dominios que quedan ("test" y "otro") existen para las
 * rutas, y son lo que permite comprobar lo que el refactor persigue: que dos
 * areas estudien el mismo concepto sin que aparezca una segunda copia.
 */
import { sql } from "kysely";
import { SESSION_COOKIE } from "../../src/api/cookies.js";
import { db } from "../../src/db/client.js";
import type { EntityStatus, UserRole } from "../../src/db/schema.js";
import { appendGraphEvent } from "../../src/engine/graphEvent.js";
import { hashPassword } from "../../src/engine/passwords.js";
import { createSession } from "../../src/engine/sessions.js";
import type { CurrentUser } from "../../src/engine/users.js";

/** Orden seguro para TRUNCATE ... CASCADE. */
const MODEL_TABLES = [
  "admin_audit_log",
  "translation_job",
  // La memoria de traduccion la escriben las correcciones humanas, asi que un
  // test que corrija un nombre dejaria la entrada viva para el siguiente. El
  // glosario NO se trunca: sus filas son datos de referencia de la migracion.
  "translation_memory",
  "user_session",
  "snapshot_relation_state",
  "snapshot_concept_state",
  "graph_snapshot",
  "graph_event",
  "review",
  "proposal",
  "learning_path_block_concept",
  "learning_path_block",
  "learning_path",
  "evidence",
  "source",
  "relation_head",
  "relation_version",
  "relation",
  "concept_head",
  "concept_version",
  "concept_domain_legacy",
  "concept",
  "concept_kind",
  "relation_type",
  "app_user",
  "domain",
  "knowledge_space",
] as const;

export interface Fixtures {
  /**
   * Los dominios siguen existiendo, pero solo agrupan RUTAS: ninguno de los
   * conceptos de estos fixtures pertenece a uno.
   */
  domainId: string;
  domainCode: string;
  otherDomainId: string;
  otherDomainCode: string;
  users: {
    author: CurrentUser;
    otherAuthor: CurrentUser;
    reviewer: CurrentUser;
    admin: CurrentUser;
  };
  kinds: { generic: string; widget: string };
  /** Tipos de relacion. Todos del motor desde la 0014: no hay tipos de dominio. */
  relationTypes: {
    /** aciclico, many-to-many, con inversa */
    dependsOn: string;
    isDependencyOf: string;
    /** simetrico y admite ciclos */
    relatesTo: string;
    /** aciclico, sin inversa */
    buildsOn: string;
    /** one-to-one, para la regla de cardinalidad */
    supersedes: string;
  };
  sourceId: string;
}

/**
 * Cortafuegos: los fixtures NO truncan una base que no sea de test.
 *
 * `backend/vitest.config.ts` sobreescribe `DATABASE_URL` para apuntar a
 * `phoenix_knowledge_test`, y eso basta... mientras vitest use esa
 * configuracion. Si se invoca `npx vitest` desde la RAIZ del repo, vitest no
 * encuentra config —no hay `vitest.config.ts` en la raiz—, resuelve igualmente
 * los ficheros de `backend/test/` y cae al `DATABASE_URL` de `.env`, que es la
 * base de DESARROLLO. El TRUNCATE ... CASCADE de abajo se la lleva por delante.
 *
 * Eso ya paso una vez y costo el catalogo entero de una base local. La
 * proteccion no puede depender de desde donde se teclee el comando: se
 * comprueba aqui, justo antes de destruir, contra la base a la que se esta
 * conectado de verdad.
 */
async function assertTestDatabase(): Promise<void> {
  const { rows } = await sql<{ name: string }>`SELECT current_database() AS name`.execute(db);
  const name = rows[0]?.name ?? "desconocida";
  if (!name.endsWith("_test")) {
    throw new Error(
      `Los fixtures iban a truncar "${name}", que no es una base de test.\n` +
        "Ejecuta los tests desde backend/ (npm test --workspace backend), no desde la raiz:\n" +
        "solo backend/vitest.config.ts apunta DATABASE_URL a phoenix_knowledge_test.",
    );
  }
}

export async function resetDatabase(): Promise<void> {
  await assertTestDatabase();
  await sql
    .raw(`TRUNCATE TABLE ${MODEL_TABLES.join(", ")} RESTART IDENTITY CASCADE`)
    .execute(db);
}

/** Contrasena de todas las cuentas de prueba. */
export const TEST_PASSWORD = "contrasena-de-prueba";

/**
 * Un unico scrypt por proceso de test, reutilizado por las cuatro cuentas.
 *
 * `setupFixtures` corre en cada `beforeEach`, y scrypt esta calibrado para ser
 * caro a proposito: derivarlo por usuario y por test anadiria decimas de segundo
 * a cada uno para no comprobar nada. Lo que los tests ejercitan es el flujo de
 * sesion, no el coste de la KDF.
 */
let cachedHash: Promise<string> | null = null;

function testPasswordHash(): Promise<string> {
  cachedHash ??= hashPassword(TEST_PASSWORD);
  return cachedHash;
}

async function createUser(username: string, role: UserRole): Promise<CurrentUser> {
  return db
    .insertInto("app_user")
    .values({
      username,
      email: `${username}@test.local`,
      role,
      password_hash: await testPasswordHash(),
      password_updated_at: new Date(),
    })
    .returning(["id", "username", "email", "role", "bio"])
    .executeTakeFirstOrThrow();
}

/**
 * Abre una sesion y devuelve la cabecera `Cookie` que la lleva. Para los tests
 * que pasan por HTTP: llamar a `createSession` es mas directo que hacer login
 * real, y lo que quieren probar esos tests no es el login.
 */
export async function sessionCookie(user: CurrentUser): Promise<string> {
  const { token } = await createSession(user.id);
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}`;
}

export async function setupFixtures(): Promise<Fixtures> {
  await resetDatabase();

  await db.insertInto("knowledge_space").values({
    code: "computer-science",
    name: "Computer Science",
    description: "Espacio de prueba",
  }).execute();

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

  // Dos clasificaciones, ambas del catalogo comun: ya no existe "propia de un
  // dominio" contra la que contrastar.
  const generic = await db
    .insertInto("concept_kind")
    .values({ code: "abstract_concept", label: "Concepto abstracto" })
    .returning("id")
    .executeTakeFirstOrThrow();

  const widget = await db
    .insertInto("concept_kind")
    .values({ code: "widget", label: "Widget" })
    .returning("id")
    .executeTakeFirstOrThrow();

  // depends_on <-> is_dependency_of como par inverso mutuo. Se insertan sin
  // inversa y se enlazan despues: el trigger check_inverse_consistency exige que
  // el enlace sea mutuo, y no puede serlo mientras la otra fila no exista.
  const dependsOn = await db
    .insertInto("relation_type")
    .values({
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
      code: "relates_to",
      label: "Se relaciona con",
      is_symmetric: true,
      allow_cycles: true,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const buildsOn = await db
    .insertInto("relation_type")
    .values({
      code: "builds_on",
      label: "Se apoya en",
      allow_cycles: false,
    })
    .returning("id")
    .executeTakeFirstOrThrow();

  const supersedes = await db
    .insertInto("relation_type")
    .values({
      code: "supersedes",
      label: "Sustituye a",
      allow_cycles: false,
      cardinality: "one-to-one",
    })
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
    kinds: { generic: generic.id, widget: widget.id },
    relationTypes: {
      dependsOn: dependsOn.id,
      isDependencyOf: isDependencyOf.id,
      relatesTo: relatesTo.id,
      buildsOn: buildsOn.id,
      supersedes: supersedes.id,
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
  const authorId = fixtures.users.author.id;

  const concept = await db
    .insertInto("concept")
    .values({ slug: options.slug })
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
  _fixtures: Fixtures,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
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
      .where("slug", "=", options.sourceSlug)
      .executeTakeFirstOrThrow(),
    db
      .selectFrom("concept")
      .select("id")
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
      proposalId: proposal.id,
      entityType: "relation",
      entityId: relation.id,
      fromVersionId: null,
      toVersionId: version.id,
    }),
  );

  return { relationId: relation.id, versionId: version.id };
}

export interface PublishRouteOptions {
  domainId: string;
  slug: string;
  title?: string;
  status?: "draft" | "published";
  blocks: Array<{
    title: string;
    concepts: Array<{
      conceptId: string;
      role?: "primary" | "support";
      context?: string;
      required?: boolean;
    }>;
  }>;
}

/**
 * Crea una ruta con sus bloques directamente.
 *
 * Existe para los tests del refactor: lo que hay que poder montar en dos lineas
 * es "dos rutas de dominios distintos que usan el mismo concepto", que es el
 * caso que antes era imposible.
 */
export async function publishRoute(
  fixtures: Fixtures,
  options: PublishRouteOptions,
): Promise<{ routeId: string }> {
  const route = await db
    .insertInto("learning_path")
    .values({
      domain_id: options.domainId,
      slug: options.slug,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  const routeVersion = await db.insertInto("learning_path_version").values({
    path_id: route.id, version_num: 1, title: options.title ?? options.slug,
    description: "Ruta de fixture.", status: options.status ?? "published",
    created_by: fixtures.users.admin.id,
  }).returning("id").executeTakeFirstOrThrow();
  await db.insertInto("learning_path_head").values({ path_id: route.id, current_version_id: routeVersion.id }).execute();

  for (const [index, block] of options.blocks.entries()) {
    const inserted = await db
      .insertInto("learning_path_block")
      .values({
        path_version_id: routeVersion.id,
        position: index + 1,
        title: block.title,
        intro: "",
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    await db
      .insertInto("learning_path_block_concept")
      .values(
        block.concepts.map((concept, conceptIndex) => ({
          learning_path_block_id: inserted.id,
          concept_id: concept.conceptId,
          role: concept.role ?? ("primary" as const),
          position: conceptIndex + 1,
          context: concept.context ?? "",
          required: concept.required ?? true,
        })),
      )
      .execute();
  }

  return { routeId: route.id };
}
