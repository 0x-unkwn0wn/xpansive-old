/**
 * Siembra el dominio "cs" con conceptos y relaciones reales de informatica.
 *
 * El contenido no se escribe "a pelo" sobre el grafo: cada concepto y cada
 * relacion entra por el mismo camino que usa la API, es decir
 * propuesta -> version -> head -> graph_event, con la propuesta ya marcada como
 * `merged`. Asi el estado sembrado es indistinguible del que produciria el flujo
 * normal, y la historia del dominio queda completa desde el evento 1.
 *
 * Uso:
 *   npm run seed             # falla si el dominio ya existe
 *   npm run seed -- --reset  # borra el contenido del modelo y vuelve a sembrar
 */
import { sql, type Transaction } from "kysely";
import { closeDb, db } from "../../db/client.js";
import type { Database } from "../../db/schema.js";
import { appendGraphEvent } from "../../engine/graphEvent.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import * as cs from "./csDomain.js";

/** Tablas del modelo, en orden seguro para TRUNCATE ... CASCADE. */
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

async function truncateModel(trx: Transaction<Database>): Promise<void> {
  await sql.raw(
    `TRUNCATE TABLE ${MODEL_TABLES.join(", ")} RESTART IDENTITY CASCADE`,
  ).execute(trx);
}

export interface SeedResult {
  domainId: string;
  users: number;
  conceptKinds: number;
  relationTypes: number;
  sources: number;
  concepts: number;
  relations: number;
  events: number;
}

export async function seed(options: { reset?: boolean } = {}): Promise<SeedResult> {
  return db.transaction().execute(async (trx) => {
    if (options.reset === true) {
      await truncateModel(trx);
    }

    const existing = await trx
      .selectFrom("domain")
      .select("id")
      .where("code", "=", cs.domainCode)
      .executeTakeFirst();

    if (existing !== undefined) {
      throw new Error(
        `El dominio "${cs.domainCode}" ya existe. Usa "npm run seed -- --reset" ` +
          `para vaciar el modelo y volver a sembrarlo, o "npm run db:reset" para ` +
          `recrear la base entera.`,
      );
    }

    // --- 1. Dominio ---
    const domain = await trx
      .insertInto("domain")
      .values({ code: cs.domainCode, name: cs.domainName })
      .returning("id")
      .executeTakeFirstOrThrow();
    const domainId = domain.id;

    // --- 2. Usuarios ---
    const userRows = await trx
      .insertInto("app_user")
      .values(
        cs.users.map((u) => ({
          username: u.username,
          email: u.email,
          role: u.role,
        })),
      )
      .returning(["id", "username"])
      .execute();

    const userIdByUsername = new Map(userRows.map((r) => [r.username, r.id]));
    const authorId = userIdByUsername.get(cs.seedAuthorUsername);
    if (authorId === undefined) {
      throw new Error(
        `seedAuthorUsername "${cs.seedAuthorUsername}" no esta en la lista de usuarios`,
      );
    }

    // --- 3. Clasificaciones de concepto ---
    const kindRows = await trx
      .insertInto("concept_kind")
      .values(
        cs.conceptKinds.map((k) => ({
          domain_id: k.generic === true ? null : domainId,
          code: k.code,
          label: k.label,
        })),
      )
      .returning(["id", "code"])
      .execute();
    const kindIdByCode = new Map(kindRows.map((r) => [r.code, r.id]));

    // --- 4. Tipos de relacion ---
    // Dos pasadas: primero sin inversa, luego se enlazan. El trigger
    // check_inverse_consistency exige que el enlace sea mutuo, y no puede serlo
    // mientras la otra fila no exista.
    const typeRows = await trx
      .insertInto("relation_type")
      .values(
        cs.relationTypes.map((t) => ({
          domain_id: t.generic === true ? null : domainId,
          code: t.code,
          label: t.label,
          inverse_type_id: null,
          is_symmetric: t.isSymmetric ?? false,
          is_transitive: t.isTransitive ?? false,
          allow_cycles: t.allowCycles ?? false,
          cardinality: t.cardinality ?? "many-to-many",
        })),
      )
      .returning(["id", "code"])
      .execute();
    const typeIdByCode = new Map(typeRows.map((r) => [r.code, r.id]));

    for (const t of cs.relationTypes) {
      if (t.inverse === undefined) continue;
      const selfId = typeIdByCode.get(t.code);
      const inverseId = typeIdByCode.get(t.inverse);
      if (selfId === undefined || inverseId === undefined) {
        throw new Error(`Tipo de relacion inverso desconocido: ${t.code} -> ${t.inverse}`);
      }
      await trx
        .updateTable("relation_type")
        .set({ inverse_type_id: inverseId })
        .where("id", "=", selfId)
        .execute();
    }

    // --- 5. Fuentes ---
    const sourceRows = await trx
      .insertInto("source")
      .values(
        cs.sources.map((s) => ({
          title: s.title,
          url: s.url ?? null,
          citation: s.citation ?? null,
          source_type: s.sourceType,
        })),
      )
      .returning(["id", "title"])
      .execute();
    const sourceIdByTitle = new Map(sourceRows.map((r) => [r.title, r.id]));
    const sourceIdByKey = new Map<string, string>();
    for (const s of cs.sources) {
      const id = sourceIdByTitle.get(s.title);
      if (id === undefined) {
        throw new Error(`No se pudo resolver el id de la fuente "${s.key}"`);
      }
      sourceIdByKey.set(s.key, id);
    }

    let events = 0;
    const conceptIdBySlug = new Map<string, string>();

    // --- 6. Conceptos: propuesta -> identidad -> version -> head -> evento ---
    for (const c of cs.concepts) {
      const kindId = kindIdByCode.get(c.kind);
      if (kindId === undefined) {
        throw new Error(`Concepto "${c.slug}": concept_kind desconocido "${c.kind}"`);
      }

      const concept = await trx
        .insertInto("concept")
        .values({ domain_id: domainId, slug: c.slug })
        .returning("id")
        .executeTakeFirstOrThrow();

      const proposal = await trx
        .insertInto("proposal")
        .values({
          author_id: authorId,
          kind: "create_concept",
          payload: JSON.stringify({
            slug: c.slug,
            name: c.name,
            kind: c.kind,
            aliases: c.aliases ?? [],
            summary: c.summary,
            body: c.body,
            origin: "seed",
          }),
          target_concept_id: concept.id,
          status: "merged",
          // null, no un informe a medias: este contenido NO paso por el motor de
          // validacion, y eso es exactamente lo que significa null. Un objeto con
          // forma propia obligaba a la interfaz a adivinar, y acababa diciendo
          // "limpia" de algo que nadie comprobo. La procedencia ya la marca
          // payload.origin = "seed".
          validation_report: null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const version = await trx
        .insertInto("concept_version")
        .values({
          concept_id: concept.id,
          version_num: 1,
          kind_id: kindId,
          name: c.name,
          aliases: c.aliases ?? [],
          summary: c.summary,
          body: c.body,
          status: "published",
          created_by: authorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await trx
        .insertInto("concept_head")
        .values({ concept_id: concept.id, current_version_id: version.id })
        .execute();

      await appendGraphEvent(trx, {
        domainId,
        proposalId: proposal.id,
        entityType: "concept",
        entityId: concept.id,
        fromVersionId: null,
        toVersionId: version.id,
      });
      events += 1;

      // La evidencia respalda UNA version concreta: al crear una version nueva
      // hay que volver a vincularla. Lo hace el merge, arrastrandola desde la
      // version vigente (engine/evidence.ts); sin eso cada edicion perderia las
      // fuentes.
      for (const key of c.sources ?? []) {
        const sourceId = sourceIdByKey.get(key);
        if (sourceId === undefined) {
          throw new Error(`Concepto "${c.slug}": fuente desconocida "${key}"`);
        }
        await trx
          .insertInto("evidence")
          .values({
            source_id: sourceId,
            concept_version_id: version.id,
            relation_version_id: null,
            note: null,
          })
          .execute();
      }

      conceptIdBySlug.set(c.slug, concept.id);
    }

    // --- 7. Relaciones: mismo camino ---
    for (const r of cs.relations) {
      const sourceConceptId = conceptIdBySlug.get(r.source);
      const targetConceptId = conceptIdBySlug.get(r.target);
      const relationTypeId = typeIdByCode.get(r.type);

      if (sourceConceptId === undefined || targetConceptId === undefined) {
        throw new Error(
          `Relacion ${r.source} -${r.type}-> ${r.target}: concepto inexistente`,
        );
      }
      if (relationTypeId === undefined) {
        throw new Error(
          `Relacion ${r.source} -${r.type}-> ${r.target}: tipo desconocido`,
        );
      }

      // La identidad de una relacion no tiene columnas propias mas alla de sus
      // defaults: hace falta DEFAULT VALUES, no un values() vacio.
      const relation = await trx
        .insertInto("relation")
        .defaultValues()
        .returning("id")
        .executeTakeFirstOrThrow();

      const proposal = await trx
        .insertInto("proposal")
        .values({
          author_id: authorId,
          kind: "create_relation",
          payload: JSON.stringify({
            source_slug: r.source,
            relation_type: r.type,
            target_slug: r.target,
            origin: "seed",
          }),
          target_relation_id: relation.id,
          status: "merged",
          // null, no un informe a medias: este contenido NO paso por el motor de
          // validacion, y eso es exactamente lo que significa null. Un objeto con
          // forma propia obligaba a la interfaz a adivinar, y acababa diciendo
          // "limpia" de algo que nadie comprobo. La procedencia ya la marca
          // payload.origin = "seed".
          validation_report: null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      const version = await trx
        .insertInto("relation_version")
        .values({
          relation_id: relation.id,
          version_num: 1,
          source_concept_id: sourceConceptId,
          target_concept_id: targetConceptId,
          relation_type_id: relationTypeId,
          status: "published",
          created_by: authorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await trx
        .insertInto("relation_head")
        .values({ relation_id: relation.id, current_version_id: version.id })
        .execute();

      await appendGraphEvent(trx, {
        domainId,
        proposalId: proposal.id,
        entityType: "relation",
        entityId: relation.id,
        fromVersionId: null,
        toVersionId: version.id,
      });
      events += 1;
    }

    return {
      domainId,
      users: cs.users.length,
      conceptKinds: cs.conceptKinds.length,
      relationTypes: cs.relationTypes.length,
      sources: cs.sources.length,
      concepts: cs.concepts.length,
      relations: cs.relations.length,
      events,
    };
  });
}

if (isEntrypoint(import.meta.url)) {
  const reset = process.argv.includes("--reset");
  try {
    const result = await seed({ reset });
    console.log(`Dominio "${cs.domainCode}" sembrado (${result.domainId}):`);
    console.log(`  usuarios              ${result.users}`);
    console.log(`  clases de concepto    ${result.conceptKinds}`);
    console.log(`  tipos de relacion     ${result.relationTypes}`);
    console.log(`  fuentes               ${result.sources}`);
    console.log(`  conceptos publicados  ${result.concepts}`);
    console.log(`  relaciones publicadas ${result.relations}`);
    console.log(`  eventos de grafo      ${result.events}`);
  } catch (error) {
    console.error("Fallo el seed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
