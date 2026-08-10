/** Seed aditivo e idempotente del área DB y de su vocabulario global. */
import { closeDb, db } from "../../db/client.js";
import { putMarkdown } from "../../content/contentStore.js";
import { appendGraphEvent } from "../../engine/graphEvent.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import { seedAuthorUsername } from "./csDomain.js";
import * as databaseData from "./dbDomain.js";
import type { SeedConcept, SeedLearningPath, SeedRelation, SeedSource } from "./csDomain.js";
import { seedRouteMetadata } from "./routeMetadata.js";

export interface AreaSeedData {
  domainCode: string;
  domainName: string;
  domainDescription: string;
  sources: SeedSource[];
  concepts: SeedConcept[];
  relations: SeedRelation[];
  learningPaths: SeedLearningPath[];
}

/** Rutas del área histórica `cs`, redistribuidas sin cambiar su identidad. */
const LEGACY_ROUTE_AREA: Readonly<Record<string, string>> = {
  "fundamentos-redes": "computer-systems",
  "viaje-de-un-paquete": "computer-systems",
  "de-url-a-respuesta": "backend",
  "web-moderna-y-confianza": "backend",
  "como-funciona-un-contenedor": "devops",
  "de-dockerfile-a-aplicacion": "devops",
  "como-funciona-git": "software",
  "de-python-a-proceso": "programming-languages",
};

export interface AreaSeedResult {
  domainCreated: boolean;
  conceptsCreated: number;
  relationsCreated: number;
  routesCreated: number;
}

export async function seedArea(data: AreaSeedData): Promise<AreaSeedResult> {
  return db.transaction().execute(async (trx) => {
    const existingDomain = await trx.selectFrom("domain").select("id")
      .where("code", "=", data.domainCode).executeTakeFirst();
    const domain = existingDomain ?? await trx.insertInto("domain").values({
      code: data.domainCode, name: data.domainName, description: data.domainDescription,
    }).returning("id").executeTakeFirstOrThrow();

    const author = await trx.selectFrom("app_user").select("id")
      .where("username", "=", seedAuthorUsername).executeTakeFirst();
    if (author === undefined) throw new Error(`No existe el autor "${seedAuthorUsername}". Ejecuta primero el seed principal.`);

    const kindRows = await trx.selectFrom("concept_kind").select(["id", "code"]).execute();
    const kindIds = new Map(kindRows.map((row) => [row.code, row.id]));
    const typeRows = await trx.selectFrom("relation_type").select(["id", "code"]).execute();
    const typeIds = new Map(typeRows.map((row) => [row.code, row.id]));

    const sourceTitles = data.sources.map((source) => source.title);
    const existingSources = await trx.selectFrom("source").select(["id", "title"])
      .where("title", "in", sourceTitles).execute();
    const sourceIds = new Map(existingSources.map((row) => [row.title, row.id]));
    for (const source of data.sources) {
      if (sourceIds.has(source.title)) continue;
      const row = await trx.insertInto("source").values({
        title: source.title, url: source.url ?? null, citation: source.citation ?? null,
        source_type: source.sourceType,
      }).returning("id").executeTakeFirstOrThrow();
      sourceIds.set(source.title, row.id);
    }
    const sourceIdByKey = new Map(data.sources.map((source) => [source.key, sourceIds.get(source.title)!]));

    const requiredSlugs = [...new Set([
      ...data.concepts.map((concept) => concept.slug),
      ...data.relations.flatMap((relation) => [relation.source, relation.target]),
      ...data.learningPaths.flatMap((path) => path.blocks.flatMap((block) => block.concepts.map((concept) => concept.slug))),
    ])];
    const existingConcepts = await trx.selectFrom("concept").select(["id", "slug"])
      .where("slug", "in", requiredSlugs).execute();
    const conceptIds = new Map(existingConcepts.map((row) => [row.slug, row.id]));
    let conceptsCreated = 0;
    for (const conceptData of data.concepts) {
      if (conceptIds.has(conceptData.slug)) continue;
      const kindId = kindIds.get(conceptData.kind);
      if (kindId === undefined) throw new Error(`Clasificación desconocida: ${conceptData.kind}`);
      const concept = await trx.insertInto("concept").values({ slug: conceptData.slug })
        .returning("id").executeTakeFirstOrThrow();
      const contentHash = await putMarkdown(trx, conceptData.body);
      const proposal = await trx.insertInto("proposal").values({
        author_id: author.id, kind: "create_concept", target_concept_id: concept.id,
        status: "merged", validation_report: null,
        payload: JSON.stringify({ ...conceptData, origin: "seed" }),
      }).returning("id").executeTakeFirstOrThrow();
      const version = await trx.insertInto("concept_version").values({
        concept_id: concept.id, version_num: 1, kind_id: kindId, name: conceptData.name,
        aliases: conceptData.aliases ?? [], summary: conceptData.summary, body: null,
        content_hash: contentHash,
        status: "published", created_by: author.id,
      }).returning("id").executeTakeFirstOrThrow();
      await trx.insertInto("concept_head").values({ concept_id: concept.id, current_version_id: version.id }).execute();
      for (const sourceKey of conceptData.sources ?? []) {
        const sourceId = sourceIdByKey.get(sourceKey);
        if (sourceId === undefined) throw new Error(`Fuente desconocida: ${sourceKey}`);
        await trx.insertInto("evidence").values({ source_id: sourceId, concept_version_id: version.id, relation_version_id: null, note: null }).execute();
      }
      await appendGraphEvent(trx, { proposalId: proposal.id, entityType: "concept", entityId: concept.id, fromVersionId: null, toVersionId: version.id });
      conceptIds.set(conceptData.slug, concept.id);
      conceptsCreated += 1;
    }

    let relationsCreated = 0;
    for (const relationData of data.relations) {
      const sourceId = conceptIds.get(relationData.source);
      const targetId = conceptIds.get(relationData.target);
      const typeId = typeIds.get(relationData.type);
      if (sourceId === undefined || targetId === undefined || typeId === undefined) throw new Error(`Relación DB incompleta: ${relationData.source} -${relationData.type}-> ${relationData.target}`);
      const exists = await trx.selectFrom("relation_version").select("id")
        .where("source_concept_id", "=", sourceId).where("target_concept_id", "=", targetId)
        .where("relation_type_id", "=", typeId).where("status", "=", "published").executeTakeFirst();
      if (exists !== undefined) continue;
      const relation = await trx.insertInto("relation").defaultValues().returning("id").executeTakeFirstOrThrow();
      const proposal = await trx.insertInto("proposal").values({
        author_id: author.id, kind: "create_relation", target_relation_id: relation.id,
        status: "merged", validation_report: null,
        payload: JSON.stringify({ source_slug: relationData.source, relation_type: relationData.type, target_slug: relationData.target, origin: "seed" }),
      }).returning("id").executeTakeFirstOrThrow();
      const version = await trx.insertInto("relation_version").values({
        relation_id: relation.id, version_num: 1, source_concept_id: sourceId,
        target_concept_id: targetId, relation_type_id: typeId, status: "published", created_by: author.id,
      }).returning("id").executeTakeFirstOrThrow();
      await trx.insertInto("relation_head").values({ relation_id: relation.id, current_version_id: version.id }).execute();
      await appendGraphEvent(trx, { proposalId: proposal.id, entityType: "relation", entityId: relation.id, fromVersionId: null, toVersionId: version.id });
      relationsCreated += 1;
    }

    const existingPaths = await trx.selectFrom("learning_path").select("slug")
      .where("slug", "in", data.learningPaths.map((path) => path.slug)).execute();
    const existingPathSlugs = new Set(existingPaths.map((path) => path.slug));
    let routesCreated = 0;
    for (const path of data.learningPaths) {
      if (existingPathSlugs.has(path.slug)) continue;
      const metadata = seedRouteMetadata(path.slug);
      const route = await trx.insertInto("learning_path").values({ domain_id: domain.id, slug: path.slug }).returning("id").executeTakeFirstOrThrow();
      const version = await trx.insertInto("learning_path_version").values({ path_id: route.id, version_num: 1, title: path.title, description: path.description, difficulty: metadata.difficulty, path_type: metadata.type, status: path.status, created_by: author.id }).returning("id").executeTakeFirstOrThrow();
      await trx.insertInto("learning_path_head").values({ path_id: route.id, current_version_id: version.id }).execute();
      for (const [blockIndex, block] of path.blocks.entries()) {
        const blockRow = await trx.insertInto("learning_path_block").values({ path_version_id: version.id, position: blockIndex + 1, title: block.title, intro: block.intro }).returning("id").executeTakeFirstOrThrow();
        await trx.insertInto("learning_path_block_concept").values(block.concepts.map((concept, index) => ({
          learning_path_block_id: blockRow.id, concept_id: conceptIds.get(concept.slug)!, role: concept.role,
          position: index + 1, context: concept.context ?? "",
        }))).execute();
      }
      routesCreated += 1;
    }
    const inheritedSlugs = Object.entries(LEGACY_ROUTE_AREA).filter(([, code]) => code === data.domainCode).map(([slug]) => slug);
    if (inheritedSlugs.length > 0) {
      await trx.updateTable("learning_path").set({ domain_id: domain.id }).where("slug", "in", inheritedSlugs).execute();
    }
    return { domainCreated: existingDomain === undefined, conceptsCreated, relationsCreated, routesCreated };
  });
}

export function seedDatabase(): Promise<AreaSeedResult> {
  return seedArea(databaseData);
}

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seedDatabase();
    console.log(`Área "${databaseData.domainCode}" ${result.domainCreated ? "creada" : "conservada"}.`);
    console.log(`  conceptos creados      ${result.conceptsCreated}`);
    console.log(`  relaciones creadas     ${result.relationsCreated}`);
    console.log(`  rutas creadas          ${result.routesCreated}`);
  } finally {
    await closeDb();
  }
}
