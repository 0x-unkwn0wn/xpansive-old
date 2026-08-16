/**
 * Siembra el dominio "cs" con conceptos y relaciones reales de informatica.
 *
 * El contenido no se escribe "a pelo" sobre el grafo: cada concepto y cada
 * relacion entra por el mismo camino que usa la API, es decir
 * propuesta -> version -> head -> graph_event, con la propuesta ya marcada como
 * `merged`. Asi el estado sembrado es indistinguible del que produciria el flujo
 * normal, y la historia del dominio queda completa desde el evento 1.
 *
 * **El seed puebla una base vacia, una sola vez, y nunca destruye nada.** Si el
 * dominio ya existe no toca la base y lo dice: es un no-op, no un error, para
 * que se pueda dejar en el arranque de un despliegue sin que la segunda vez
 * tumbe el proceso.
 *
 * Antes existia `--reset`, que hacia TRUNCATE del modelo entero —dominios,
 * conceptos, relaciones, rutas y su historia— para volver a sembrar encima. Se
 * retiro: en cuanto hay mas de un dominio y contenido creado por personas, un
 * comando que vacia el modelo es una perdida de datos esperando a que alguien lo
 * escriba por costumbre, y lo que borraba no era "el seed", era todo. Para
 * Para volver a sembrar el contenido local esta `npm run db:reset`, que vacia
 * el modelo editorial pero conserva todas las cuentas y sus contrasenas.
 *
 * Uso:
 *   npm run seed   # siembra si la base esta vacia; si no, no hace nada
 */
import { config } from "../../config.js";
import { closeDb, db } from "../../db/client.js";
import { putMarkdown } from "../../content/contentStore.js";
import { appendGraphEvent } from "../../engine/graphEvent.js";
import { hashPassword } from "../../engine/passwords.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import * as cs from "./csDomain.js";
import { seedRouteMetadata } from "./routeMetadata.js";

/**
 * Contrasena inicial de las cuentas que falten al sembrar una base nueva.
 *
 * Esta escrita aqui, en el README y en el historial de git, asi que no es un
 * secreto ni pretende serlo: es la comodidad de arrancar en local sin tener que
 * inventarse nada. En produccion esa comodidad es una cuenta de administracion
 * con contrasena publicada — `csDomain.users` incluye un `admin`, y la 0022 la
 * marca `is_protected`, de modo que ningun otro administrador podria siquiera
 * cambiarsela desde la aplicacion.
 */
export const DEFAULT_SEED_PASSWORD = "phoenix-local-dev";

/**
 * En produccion no hay valor por defecto: o se declara `SEED_PASSWORD` o el seed
 * se niega a crear cuentas. Se comprueba aqui y no en `config.ts` a proposito —
 * arrancar la API en produccion es legitimo sin esta variable; lo que no lo es
 * es sembrar cuentas nuevas sin decidir con que contrasena nacen.
 */
function seedPassword(): string {
  const fromEnv = process.env["SEED_PASSWORD"];
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;

  if (config.nodeEnv === "production") {
    throw new Error(
      "SEED_PASSWORD es obligatoria con NODE_ENV=production: el seed crea una " +
        "cuenta de administracion y su contrasena por defecto es publica. " +
        "Declarala con un valor largo y aleatorio, o siembra sin cuentas nuevas.",
    );
  }

  return DEFAULT_SEED_PASSWORD;
}

export interface SeedResult {
  domainId: string;
  users: number;
  usersCreated: number;
  conceptKinds: number;
  relationTypes: number;
  sources: number;
  concepts: number;
  relations: number;
  learningPaths: number;
  events: number;
  /**
   * La base ya estaba sembrada y no se escribio nada. Todos los contadores van a
   * cero salvo `domainId`, que apunta al dominio que ya existia.
   */
  alreadySeeded: boolean;
}

const NOTHING = {
  users: 0,
  usersCreated: 0,
  conceptKinds: 0,
  relationTypes: 0,
  sources: 0,
  concepts: 0,
  relations: 0,
  learningPaths: 0,
  events: 0,
} as const;

export async function seed(): Promise<SeedResult> {
  return db.transaction().execute(async (trx) => {
    const space = await trx.insertInto("knowledge_space").values({
      code: "computer-science",
      name: "Computer Science",
      description: "Informática, computación y disciplinas técnicas relacionadas.",
    }).onConflict((conflict) => conflict.column("code").doUpdateSet({ name: "Computer Science" }))
      .returning("id").executeTakeFirstOrThrow();
    const existing = await trx
      .selectFrom("domain")
      .select("id")
      .where("code", "=", cs.domainCode)
      .executeTakeFirst();

    // No-op y no error: el seed vive en el arranque de un despliegue, y la
    // segunda vez que corre lo correcto es no hacer nada y salir bien.
    if (existing !== undefined) {
      return { ...NOTHING, domainId: existing.id, alreadySeeded: true };
    }

    // --- 1. Dominio ---
    const domain = await trx
      .insertInto("domain")
      .values({ code: cs.domainCode, name: cs.domainName, knowledge_space_id: space.id })
      .returning("id")
      .executeTakeFirstOrThrow();
    const domainId = domain.id;

    // --- 2. Usuarios ---
    // Las cuentas viven fuera del contenido del dominio, asi que pueden existir
    // ya aunque el dominio no exista: se resuelven primero y NO se reescriben
    // email, rol, hash ni password_updated_at. El seed solo crea las que falten.
    const seedUsernames = cs.users.map((user) => user.username);
    const existingUsers = await trx
      .selectFrom("app_user")
      .select(["id", "username"])
      .where("username", "in", seedUsernames)
      .execute();
    const existingNames = new Set(existingUsers.map((user) => user.username));
    const missingUsers = cs.users.filter((user) => !existingNames.has(user.username));

    const createdUsers = missingUsers.length === 0
      ? []
      : await trx
          .insertInto("app_user")
          .values(
            missingUsers.map((user) => ({
              username: user.username,
              email: user.email,
              role: user.role,
              is_protected: user.username === cs.seedAuthorUsername,
              password_hash: null,
              password_updated_at: null,
            })),
          )
          .returning(["id", "username"])
          .execute();

    // La contrasena inicial se asigna exclusivamente a filas recien creadas.
    // Hash una vez y UPDATE en bloque para mantener una sal compartida solo en
    // estas cuentas locales, igual que hacia el seed original.
    if (createdUsers.length > 0) {
      await trx
        .updateTable("app_user")
        .set({
          password_hash: await hashPassword(seedPassword()),
          password_updated_at: new Date(),
        })
        .where("id", "in", createdUsers.map((user) => user.id))
        .execute();
    }

    const userRows = [...existingUsers, ...createdUsers];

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
        cs.conceptKinds.map((k) => ({ code: k.code, label: k.label })),
      )
      .returning(["id", "code"])
      .execute();
    const kindIdByCode = new Map(kindRows.map((r) => [r.code, r.id]));

    // --- 4. Tipos de relacion ---
    // Dos pasadas: primero sin inversa, luego se enlazan. El trigger
    // check_inverse_consistency exige que el enlace sea mutuo, y no puede serlo
    // mientras la otra fila no exista.
    //
    // El `ON CONFLICT` no es cautela generica: la migracion 0028 declara
    // `equivalent_to` para que las bases ya sembradas tambien la tengan, asi que
    // en una instalacion nueva ese tipo YA existe cuando llega el seed. Se
    // reescribe con lo declarado aqui, que es la fuente del vocabulario.
    const typeRows = await trx
      .insertInto("relation_type")
      .values(
        cs.relationTypes.map((t) => ({
          code: t.code,
          label: t.label,
          knowledge_space_id: space.id,
          inverse_type_id: null,
          is_symmetric: t.isSymmetric ?? false,
          is_transitive: t.isTransitive ?? false,
          allow_cycles: t.allowCycles ?? false,
          cardinality: t.cardinality ?? "many-to-many",
          semantic_group: t.group ?? "other",
          semantic_direction: t.direction ?? "neutral",
          traversal_weight: t.weight ?? 0.5,
          in_dependencies: t.inDependencies ?? false,
          in_learning: t.inLearning ?? false,
          in_similarity: t.inSimilarity ?? true,
          display_priority: t.displayPriority ?? 50,
        })),
      )
      .onConflict((oc) =>
        oc.columns(["knowledge_space_id", "code"]).doUpdateSet((eb) => ({
          label: eb.ref("excluded.label"),
          is_symmetric: eb.ref("excluded.is_symmetric"),
          is_transitive: eb.ref("excluded.is_transitive"),
          allow_cycles: eb.ref("excluded.allow_cycles"),
          cardinality: eb.ref("excluded.cardinality"),
          semantic_group: eb.ref("excluded.semantic_group"),
          semantic_direction: eb.ref("excluded.semantic_direction"),
          traversal_weight: eb.ref("excluded.traversal_weight"),
          in_dependencies: eb.ref("excluded.in_dependencies"),
          in_learning: eb.ref("excluded.in_learning"),
          in_similarity: eb.ref("excluded.in_similarity"),
          display_priority: eb.ref("excluded.display_priority"),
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
        .values({ slug: c.slug })
        .returning("id")
        .executeTakeFirstOrThrow();
      const contentHash = await putMarkdown(trx, c.body);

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
          body: null,
          content_hash: contentHash,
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
          status: r.status ?? "published",
          created_by: authorId,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      await trx
        .insertInto("relation_head")
        .values({ relation_id: relation.id, current_version_id: version.id })
        .execute();

      await appendGraphEvent(trx, {
        proposalId: proposal.id,
        entityType: "relation",
        entityId: relation.id,
        fromVersionId: null,
        toVersionId: version.id,
      });
      events += 1;
    }

    // --- 8. Rutas de aprendizaje: bloques editoriales, sin propuestas ni versionado ---
    for (const path of cs.learningPaths) {
      const metadata = seedRouteMetadata(path.slug);
      const route = await trx
        .insertInto("learning_path")
        .values({
          domain_id: domainId,
          slug: path.slug,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      const routeVersion = await trx.insertInto("learning_path_version").values({
        path_id: route.id, version_num: 1, title: path.title, description: path.description,
        difficulty: metadata.difficulty, path_type: metadata.type,
        status: path.status, created_by: authorId,
      }).returning("id").executeTakeFirstOrThrow();
      await trx.insertInto("learning_path_head").values({ path_id: route.id, current_version_id: routeVersion.id }).execute();

      for (const [index, block] of path.blocks.entries()) {
        const insertedBlock = await trx
          .insertInto("learning_path_block")
          .values({
            path_version_id: routeVersion.id,
            position: index + 1,
            title: block.title,
            intro: block.intro,
          })
          .returning("id")
          .executeTakeFirstOrThrow();

        await trx
          .insertInto("learning_path_block_concept")
          .values(
            block.concepts.map((concept, order) => {
              const conceptId = conceptIdBySlug.get(concept.slug);
              if (conceptId === undefined) {
                throw new Error(
                  `Ruta "${path.slug}": concepto inexistente "${concept.slug}"`,
                );
              }
              return {
                learning_path_block_id: insertedBlock.id,
                concept_id: conceptId,
                role: concept.role,
                // El orden dentro del bloque es el del dataset. Sin esto todos
                // caen en la posicion 1 por defecto y chocan entre si.
                position: order + 1,
                context: concept.context ?? "",
              };
            }),
          )
          .execute();

      }
    }

    return {
      domainId,
      users: cs.users.length,
      usersCreated: createdUsers.length,
      conceptKinds: cs.conceptKinds.length,
      relationTypes: cs.relationTypes.length,
      sources: cs.sources.length,
      concepts: cs.concepts.length,
      relations: cs.relations.length,
      learningPaths: cs.learningPaths.length,
      events,
      alreadySeeded: false,
    };
  });
}

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seed();

    if (result.alreadySeeded) {
      // Sale con 0: correr el seed dos veces no es un fallo del despliegue.
      console.log(
        `El dominio "${cs.domainCode}" ya existe (${result.domainId}): no se ha ` +
          `escrito nada.`,
      );
      console.log(
        "El seed solo puebla una base vacia. Para empezar de cero en local, " +
          '"npm run db:reset" reinicia el contenido conservando las cuentas.',
      );
    } else {
      console.log(`Dominio "${cs.domainCode}" sembrado (${result.domainId}):`);
      console.log(`  usuarios              ${result.users}`);
      console.log(`  clases de concepto    ${result.conceptKinds}`);
      console.log(`  tipos de relacion     ${result.relationTypes}`);
      console.log(`  fuentes               ${result.sources}`);
      console.log(`  conceptos publicados  ${result.concepts}`);
      console.log(`  relaciones publicadas ${result.relations}`);
      console.log(`  rutas publicadas      ${result.learningPaths}`);
      console.log(`  eventos de grafo      ${result.events}`);
      console.log("");
      // Las cuentas viven fuera del contenido del dominio, asi que pueden
      // existir ya aunque el dominio no existiera.
      if (result.usersCreated > 0) {
        console.log(
          `${result.usersCreated} cuenta(s) nueva(s) reciben la contrasena inicial ` +
            `"${seedPassword()}" (cambiala con SEED_PASSWORD).`,
        );
      } else {
        console.log("Cuentas, contrasenas y sesiones existentes conservadas sin cambios.");
      }
    }
  } catch (error) {
    console.error("Fallo el seed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
