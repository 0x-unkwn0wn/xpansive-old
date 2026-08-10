/** Restaurador aditivo del dominio editorial SEC y sus rutas. */
import { closeDb, db } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import * as sec from "./secDomain.js";
import { seedRouteMetadata } from "./routeMetadata.js";
import { seedAuthorUsername } from "./csDomain.js";

export interface SecuritySeedResult {
  domainId: string;
  domainCreated: boolean;
  routesCreated: number;
  routesExisting: number;
}

export async function seedSecurity(): Promise<SecuritySeedResult> {
  return db.transaction().execute(async (trx) => {
    const existingDomain = await trx
      .selectFrom("domain")
      .select("id")
      .where("code", "=", sec.domainCode)
      .executeTakeFirst();

    const domain = existingDomain ?? await trx
      .insertInto("domain")
      .values({ code: sec.domainCode, name: sec.domainName })
      .returning("id")
      .executeTakeFirstOrThrow();

    const author = await trx
      .selectFrom("app_user")
      .select("id")
      .where("username", "=", seedAuthorUsername)
      .executeTakeFirst();
    if (author === undefined) {
      throw new Error(
        `No existe el autor "${seedAuthorUsername}". Ejecuta primero el seed principal.`,
      );
    }

    const requiredSlugs = [
      ...new Set(
        sec.learningPaths.flatMap((path) =>
          path.blocks.flatMap((block) => block.concepts.map((concept) => concept.slug)),
        ),
      ),
    ];
    const conceptRows = await trx
      .selectFrom("concept")
      .select(["id", "slug"])
      .where("slug", "in", requiredSlugs)
      .execute();
    const conceptIdBySlug = new Map(conceptRows.map((concept) => [concept.slug, concept.id]));
    const missing = requiredSlugs.filter((slug) => !conceptIdBySlug.has(slug));
    if (missing.length > 0) {
      throw new Error(
        `SEC necesita conceptos que no existen: ${missing.join(", ")}. ` +
          "Ejecuta primero el seed principal actualizado.",
      );
    }

    const existingRoutes = await trx
      .selectFrom("learning_path")
      .select("slug")
      .where("slug", "in", sec.learningPaths.map((path) => path.slug))
      .execute();
    const existingSlugs = new Set(existingRoutes.map((route) => route.slug));
    const missingPaths = sec.learningPaths.filter((path) => !existingSlugs.has(path.slug));

    for (const path of missingPaths) {
      const metadata = seedRouteMetadata(path.slug);
      const route = await trx
        .insertInto("learning_path")
        .values({
          domain_id: domain.id,
          slug: path.slug,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      const routeVersion = await trx.insertInto("learning_path_version").values({
        path_id: route.id, version_num: 1, title: path.title, description: path.description,
        difficulty: metadata.difficulty, path_type: metadata.type,
        status: path.status, created_by: author.id,
      }).returning("id").executeTakeFirstOrThrow();
      await trx.insertInto("learning_path_head").values({ path_id: route.id, current_version_id: routeVersion.id }).execute();

      for (const [blockIndex, block] of path.blocks.entries()) {
        const insertedBlock = await trx
          .insertInto("learning_path_block")
          .values({
            path_version_id: routeVersion.id,
            position: blockIndex + 1,
            title: block.title,
            intro: block.intro,
          })
          .returning("id")
          .executeTakeFirstOrThrow();

        await trx
          .insertInto("learning_path_block_concept")
          .values(block.concepts.map((concept, conceptIndex) => ({
            learning_path_block_id: insertedBlock.id,
            concept_id: conceptIdBySlug.get(concept.slug)!,
            role: concept.role,
            position: conceptIndex + 1,
            context: concept.context ?? "",
          })))
          .execute();
      }
    }

    return {
      domainId: domain.id,
      domainCreated: existingDomain === undefined,
      routesCreated: missingPaths.length,
      routesExisting: existingRoutes.length,
    };
  });
}

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seedSecurity();
    console.log(
      `Dominio "${sec.domainCode}" ${result.domainCreated ? "creado" : "conservado"} ` +
        `(${result.domainId}).`,
    );
    console.log(`  rutas creadas          ${result.routesCreated}`);
    console.log(`  rutas ya existentes   ${result.routesExisting}`);
  } finally {
    await closeDb();
  }
}
