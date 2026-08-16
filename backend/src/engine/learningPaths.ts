/**
 * Rutas de aprendizaje.
 *
 * Una ruta no ensena contenido tecnico: guia el recorrido por los conceptos.
 * Cada bloque responde por que toca estudiar sus conceptos ahora. La explicacion
 * vive exclusivamente en las fichas del grafo.
 *
 * **Esta es la capa que hace util que los conceptos sean globales (0014).** Una
 * ruta USA conceptos que no le pertenecen y que otras rutas usan a la vez; lo
 * unico que es suyo de cada uso es el rol, el orden y el `context`. Por eso la
 * fila de `learning_path_block_concept` dejo de ser un simple vinculo: es donde
 * vive la diferencia entre "TCP en fundamentos de redes" y "TCP en analisis de
 * trafico", que antes habria obligado a tener dos TCP.
 */
import type { Kysely } from "kysely";
import type {
  Database,
  LearningPathDifficulty,
  LearningPathType,
  LearningPathConceptRole,
  LearningPathStatus,
  LearningPathProficiency,
} from "../db/schema.js";
import { BadRequestError, NotFoundError } from "../lib/errors.js";
import { getDomainByCode } from "./domains.js";
import type { CurrentUser } from "./users.js";
import type { SupportedLocale } from "../translation/locale.js";
import { READABLE_TRANSLATION_STATUSES } from "../translation/status.js";
import { loadPathPedagogy, savePathPedagogy, type StructuredPathPedagogy } from "./pathPedagogy.js";

export const LEARNING_PATH_STATUSES = ["draft", "published"] as const satisfies
  readonly LearningPathStatus[];
export const LEARNING_PATH_TYPES = [
  "fundamentals", "main", "specialized", "cross-cutting", "practical-architectural",
] as const satisfies readonly LearningPathType[];
export const LEARNING_PATH_CONCEPT_ROLES = ["primary", "support"] as const satisfies
  readonly LearningPathConceptRole[];
export const MAX_BLOCK_INTRO_WORDS = 120;

export interface LearningPathSummary {
  id: string;
  domain: { code: string; name: string };
  title: string;
  slug: string;
  description: string;
  difficulty: LearningPathDifficulty;
  type: LearningPathType;
  estimatedMinutes: number;
  prerequisites: string[];
  learningOutcome: string;
  status: LearningPathStatus;
  blockCount: number;
  createdBy: { id: string; username: string };
  createdAt: string;
  updatedAt: string;
  contentLocale?: SupportedLocale;
  translationFallback?: boolean;
}

export interface LearningPathBlockConcept {
  id: string;
  role: LearningPathConceptRole;
  position: number;
  /** Por que este concepto en esta ruta. Vacio si la ruta no lo justifica. */
  context: string;
  /** false = se puede saltar sin perder el hilo de la ruta. */
  required: boolean;
  concept: {
    id: string;
    slug: string;
    name: string;
    type: { code: string; label: string } | null;
  };
}

export interface LearningPathBlock {
  id: string;
  position: number;
  title: string;
  /** Introduccion editorial breve: por que abrir estos conceptos ahora. */
  intro: string;
  concepts: LearningPathBlockConcept[];
}

export interface LearningPathDetail extends LearningPathSummary {
  totalBlocks: number;
  totalConcepts: number;
  blocks: LearningPathBlock[];
  prerequisiteConcepts: Array<{ id: string; slug: string; name: string; required: boolean }>;
  objectives: Array<{ id: string; code: string; title: string; description: string; position: number; concepts: Array<{ id: string; slug: string; name: string }> }>;
  outcomes: Array<{ id: string; slug: string; name: string; proficiency: LearningPathProficiency }>;
  coverage: { routeConceptCount: number; outcomeConceptCount: number; complete: boolean };
  selection: { priority: number; goalCodes: string[] };
  alternatives: Array<{ pathId: string; slug: string; title: string; relationship: "substitutable" | "complementary"; goalCodes: string[]; rationale: string }>;
  edges: Array<{ id: string; sourceItemId: string; targetItemId: string; kind: "sequence" | "prerequisite" | "alternative"; required: boolean; label: string }>;
}

export interface NewLearningPath extends Partial<StructuredPathPedagogy> {
  domainCode: string;
  title: string;
  slug: string;
  description: string;
  difficulty: LearningPathDifficulty;
  type: LearningPathType;
  estimatedMinutes: number;
  prerequisites: string[];
  learningOutcome: string;
  status: LearningPathStatus;
}

export interface LearningPathPatch {
  title?: string;
  description?: string;
  difficulty?: LearningPathDifficulty;
  type?: LearningPathType;
  estimatedMinutes?: number;
  prerequisites?: string[];
  learningOutcome?: string;
  status?: LearningPathStatus;
  prerequisiteConcepts?: StructuredPathPedagogy["prerequisiteConcepts"];
  objectives?: StructuredPathPedagogy["objectives"];
  outcomes?: StructuredPathPedagogy["outcomes"];
  selection?: StructuredPathPedagogy["selection"];
  alternatives?: StructuredPathPedagogy["alternatives"];
}

export interface ReplacementBlockConcept {
  conceptId: string;
  role: LearningPathConceptRole;
  context: string;
  required: boolean;
}

/** Una ruta que usa un concepto, vista desde el concepto. */
export interface ConceptUsage {
  domain: { code: string; name: string };
  route: { id: string; slug: string; title: string; status: LearningPathStatus };
  block: { id: string; position: number; title: string };
  role: LearningPathConceptRole;
  context: string;
  required: boolean;
}

/**
 * En que rutas se usa un concepto, y con que contexto en cada una.
 *
 * Es lo que sustituye a `concept.domain_id` como respuesta a "de que area es
 * esto": de las que lo estudian, que pueden ser varias a la vez. Devuelve
 * tambien los borradores porque el articulo lo consume un admin tan a menudo
 * como un lector; filtrarlos es cosa de quien lo pinte.
 */
export async function getConceptUsage(
  db: Kysely<Database>,
  conceptId: string,
  locale: SupportedLocale = "es",
): Promise<ConceptUsage[]> {
  const rows = await db
    .selectFrom("learning_path_block_concept as lpbc")
    .innerJoin("learning_path_block as lpb", "lpb.id", "lpbc.learning_path_block_id")
    .innerJoin("learning_path_version as lpv", "lpv.id", "lpb.path_version_id")
    .innerJoin("learning_path_head as lph", (join) =>
      join.onRef("lph.path_id", "=", "lpv.path_id").onRef("lph.current_version_id", "=", "lpv.id"),
    )
    .innerJoin("learning_path as lp", "lp.id", "lpv.path_id")
    .innerJoin("domain as d", "d.id", "lp.domain_id")
    .select([
      "lpbc.id as useId",
      "d.code as domainCode",
      "d.name as domainName",
      "lp.id as routeId",
      "lp.slug as routeSlug",
      "lpv.title as routeTitle",
      "lpv.id as pathVersionId",
      "lpv.status as routeStatus",
      "lpb.id as blockId",
      "lpb.position as blockPosition",
      "lpb.title as blockTitle",
      "lpbc.role as role",
      "lpbc.context as context",
      "lpbc.required as required",
    ])
    .where("lpbc.concept_id", "=", conceptId)
    .orderBy("d.code", "asc")
    .orderBy("lpv.title", "asc")
    .orderBy("lpb.position", "asc")
    .execute();

  const [pathTranslations, blockTranslations, useTranslations] = locale === "es" || rows.length === 0 ? [[], [], []] : await Promise.all([
    db.selectFrom("learning_path_version_translation").select(["path_version_id", "title"]).where("path_version_id", "in", [...new Set(rows.map((row) => row.pathVersionId))]).where("locale", "=", locale).where("status", "in", READABLE_TRANSLATION_STATUSES).execute(),
    db.selectFrom("learning_path_block_translation").select(["block_id", "title"]).where("block_id", "in", rows.map((row) => row.blockId)).where("locale", "=", locale).execute(),
    db.selectFrom("learning_path_block_concept_translation").select(["block_concept_id", "context"]).where("block_concept_id", "in", rows.map((row) => row.useId)).where("locale", "=", locale).execute(),
  ]);
  const pathTitles = new Map(pathTranslations.map((item) => [item.path_version_id, item.title]));
  const blockTitles = new Map(blockTranslations.map((item) => [item.block_id, item.title]));
  const contexts = new Map(useTranslations.map((item) => [item.block_concept_id, item.context]));
  return rows.map((row) => ({
    domain: { code: row.domainCode, name: row.domainName },
    route: {
      id: row.routeId,
      slug: row.routeSlug,
      title: pathTitles.get(row.pathVersionId) ?? row.routeTitle,
      status: row.routeStatus as LearningPathStatus,
    },
    block: { id: row.blockId, position: row.blockPosition, title: blockTitles.get(row.blockId) ?? row.blockTitle },
    role: row.role,
    context: contexts.get(row.useId) ?? row.context,
    required: row.required,
  }));
}

export interface ReplacementBlock {
  position: number;
  title: string;
  intro: string;
  concepts: ReplacementBlockConcept[];
}

export interface ReplacementPathEdge {
  source: { block: number; item: number };
  target: { block: number; item: number };
  kind: "sequence" | "prerequisite" | "alternative";
  required: boolean;
  label: string;
}

function toIso(value: unknown): string {
  return new Date(value as string).toISOString();
}

function wordCount(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

async function getPathIdentity(
  db: Kysely<Database>,
  id: string,
): Promise<{ id: string; slug: string }> {
  const path = await db
    .selectFrom("learning_path")
    .select(["id", "slug"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (path === undefined) {
    throw new NotFoundError(`No existe la ruta "${id}".`);
  }
  return path;
}

export async function listPublishedLearningPaths(
  db: Kysely<Database>,
  domainCode: string,
  locale: SupportedLocale = "es",
): Promise<LearningPathSummary[]> {
  const domain = await getDomainByCode(db, domainCode);
  const rows = await db
    .selectFrom("learning_path as lp")
    .innerJoin("learning_path_head as lph", "lph.path_id", "lp.id")
    .innerJoin("learning_path_version as lpv", "lpv.id", "lph.current_version_id")
    .innerJoin("app_user as u", "u.id", "lpv.created_by")
    .leftJoin("learning_path_block as lpb", "lpb.path_version_id", "lpv.id")
    .select((eb) => [
      "lp.id as id",
      "lpv.id as versionId",
      "lpv.title as title",
      "lp.slug as slug",
      "lpv.description as description",
      "lpv.difficulty as difficulty",
      "lpv.path_type as pathType",
      "lpv.estimated_minutes as estimatedMinutes",
      "lpv.prerequisites as prerequisites",
      "lpv.learning_outcome as learningOutcome",
      "lpv.status as status",
      "lp.created_at as createdAt",
      "lpv.created_at as updatedAt",
      "u.id as authorId",
      "u.username as authorUsername",
      eb.fn.count<string>("lpb.id").as("blockCount"),
    ])
    .where("lp.domain_id", "=", domain.id)
    .where("lpv.status", "=", "published")
    .groupBy([
      "lp.id",
      "lpv.id",
      "lpv.title",
      "lp.slug",
      "lpv.description",
      "lpv.difficulty",
      "lpv.path_type",
      "lpv.estimated_minutes",
      "lpv.prerequisites",
      "lpv.learning_outcome",
      "lpv.status",
      "lp.created_at",
      "lpv.created_at",
      "u.id",
      "u.username",
    ])
    .orderBy("lpv.title", "asc")
    .execute();

  const translations = locale === "es" || rows.length === 0 ? [] : await db.selectFrom("learning_path_version_translation")
    .select(["path_version_id as versionId", "title", "description", "prerequisites", "learning_outcome as learningOutcome"])
    .where("path_version_id", "in", rows.map((row) => row.versionId)).where("locale", "=", locale)
    .where("status", "in", READABLE_TRANSLATION_STATUSES).execute();
  const byVersion = new Map(translations.map((item) => [item.versionId, item]));
  return rows.map((row) => {
    const translated = byVersion.get(row.versionId);
    return ({
    id: row.id,
    domain,
    title: translated?.title ?? row.title,
    slug: row.slug,
    description: translated?.description ?? row.description,
    difficulty: row.difficulty,
    type: row.pathType,
    estimatedMinutes: row.estimatedMinutes,
    prerequisites: translated?.prerequisites ?? row.prerequisites,
    learningOutcome: translated?.learningOutcome ?? row.learningOutcome,
    status: row.status as LearningPathStatus,
    blockCount: Number(row.blockCount),
    createdBy: { id: row.authorId, username: row.authorUsername },
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    contentLocale: translated ? locale : "es", translationFallback: locale !== "es" && !translated,
  }); });
}

export async function getLearningPathBySlug(
  db: Kysely<Database>,
  slug: string,
  locale: SupportedLocale = "es",
): Promise<LearningPathDetail> {
  const row = await db
    .selectFrom("learning_path as lp")
    .innerJoin("domain as d", "d.id", "lp.domain_id")
    .innerJoin("learning_path_head as lph", "lph.path_id", "lp.id")
    .innerJoin("learning_path_version as lpv", "lpv.id", "lph.current_version_id")
    .innerJoin("app_user as u", "u.id", "lpv.created_by")
    .select([
      "lp.id as id",
      "lpv.id as versionId",
      "lpv.title as title",
      "lp.slug as slug",
      "lpv.description as description",
      "lpv.difficulty as difficulty",
      "lpv.path_type as pathType",
      "lpv.estimated_minutes as estimatedMinutes",
      "lpv.prerequisites as prerequisites",
      "lpv.learning_outcome as learningOutcome",
      "lpv.status as status",
      "lp.created_at as createdAt",
      "lpv.created_at as updatedAt",
      "d.code as domainCode",
      "d.name as domainName",
      "u.id as authorId",
      "u.username as authorUsername",
    ])
    .where("lp.slug", "=", slug)
    .executeTakeFirst();

  if (row === undefined) {
    throw new NotFoundError(`No existe la ruta "${slug}".`);
  }

  const blockRows = await db
    .selectFrom("learning_path_block")
    .select(["id", "position", "title", "intro"])
    .where("path_version_id", "=", row.versionId)
    .orderBy("position", "asc")
    .execute();

  const blockIds = blockRows.map((block) => block.id);
  const conceptRows =
    blockIds.length === 0
      ? []
      : await db
          .selectFrom("learning_path_block_concept as lpbc")
          .innerJoin("concept as c", "c.id", "lpbc.concept_id")
          .innerJoin("concept_head as h", "h.concept_id", "c.id")
          .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
          .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
          .select([
            "lpbc.id as id",
            "lpbc.learning_path_block_id as blockId",
            "lpbc.role as role",
            "lpbc.position as position",
            "lpbc.context as context",
            "lpbc.required as required",
            "c.id as conceptId",
            "c.slug as conceptSlug",
            "cv.name as conceptName",
            "cv.id as conceptVersionId",
            "ck.code as kindCode",
            "ck.label as kindLabel",
          ])
          .where("lpbc.learning_path_block_id", "in", blockIds)
          // El orden lo decide la ruta desde la 0014. Antes salia de (rol, nombre),
          // que era un orden estable pero no elegido por nadie.
          .orderBy("lpbc.position", "asc")
          .execute();

  const [pathTranslation, blockTranslations, useTranslations, conceptTranslations] = locale === "es" ? [undefined, [], [], []] : await Promise.all([
    db.selectFrom("learning_path_version_translation").select(["title", "description", "prerequisites", "learning_outcome as learningOutcome"])
      .where("path_version_id", "=", row.versionId).where("locale", "=", locale).where("status", "in", READABLE_TRANSLATION_STATUSES).executeTakeFirst(),
    blockIds.length === 0 ? Promise.resolve([]) : db.selectFrom("learning_path_block_translation").selectAll().where("block_id", "in", blockIds).where("locale", "=", locale).execute(),
    conceptRows.length === 0 ? Promise.resolve([]) : db.selectFrom("learning_path_block_concept_translation").selectAll().where("block_concept_id", "in", conceptRows.map((item) => item.id)).where("locale", "=", locale).execute(),
    conceptRows.length === 0 ? Promise.resolve([]) : db.selectFrom("concept_version_translation").select(["concept_version_id", "name"]).where("concept_version_id", "in", conceptRows.map((item) => item.conceptVersionId)).where("locale", "=", locale).where("status", "in", READABLE_TRANSLATION_STATUSES).execute(),
  ]);
  const blockTranslationById = new Map(blockTranslations.map((item) => [item.block_id, item]));
  const useTranslationById = new Map(useTranslations.map((item) => [item.block_concept_id, item.context]));
  const conceptTranslationById = new Map(conceptTranslations.map((item) => [item.concept_version_id, item.name]));

  const conceptsByBlock = new Map<string, LearningPathBlockConcept[]>();
  for (const concept of conceptRows) {
    const items = conceptsByBlock.get(concept.blockId) ?? [];
    items.push({
      id: concept.id,
      role: concept.role,
      position: concept.position,
      context: useTranslationById.get(concept.id) ?? concept.context,
      required: concept.required,
      concept: {
        id: concept.conceptId,
        slug: concept.conceptSlug,
        name: conceptTranslationById.get(concept.conceptVersionId) ?? concept.conceptName,
        type:
          concept.kindCode !== null && concept.kindLabel !== null
            ? { code: concept.kindCode, label: concept.kindLabel }
            : null,
      },
    });
    conceptsByBlock.set(concept.blockId, items);
  }

  const blocks = blockRows.map((block) => ({
    id: block.id,
    position: block.position,
    title: blockTranslationById.get(block.id)?.title ?? block.title,
    intro: blockTranslationById.get(block.id)?.intro ?? block.intro,
    concepts: conceptsByBlock.get(block.id) ?? [],
  }));
  const pedagogy = await loadPathPedagogy(db, row.versionId);
  const edges = await db.selectFrom("learning_path_edge").select([
    "id", "source_item_id as sourceItemId", "target_item_id as targetItemId", "kind", "required", "label",
  ]).where("path_version_id", "=", row.versionId).orderBy("kind").execute();

  return {
    id: row.id,
    domain: { code: row.domainCode, name: row.domainName },
    title: pathTranslation?.title ?? row.title,
    slug: row.slug,
    description: pathTranslation?.description ?? row.description,
    difficulty: row.difficulty,
    type: row.pathType,
    estimatedMinutes: row.estimatedMinutes,
    prerequisites: pathTranslation?.prerequisites ?? row.prerequisites,
    learningOutcome: pathTranslation?.learningOutcome ?? row.learningOutcome,
    status: row.status as LearningPathStatus,
    blockCount: blocks.length,
    totalBlocks: blocks.length,
    totalConcepts: conceptRows.length,
    createdBy: { id: row.authorId, username: row.authorUsername },
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    blocks,
    ...pedagogy,
    edges,
    coverage: { routeConceptCount: new Set(conceptRows.map((item) => item.conceptId)).size, outcomeConceptCount: pedagogy.outcomes.length, complete: conceptRows.length > 0 && new Set(conceptRows.map((item) => item.conceptId)).size === pedagogy.outcomes.length },
    contentLocale: pathTranslation ? locale : "es",
    translationFallback: locale !== "es" && !pathTranslation,
  };
}

export async function createLearningPath(
  db: Kysely<Database>,
  actor: CurrentUser,
  input: NewLearningPath,
): Promise<LearningPathDetail> {
  const domain = await getDomainByCode(db, input.domainCode);
  const row = await db.transaction().execute(async (trx) => {
    const path = await trx.insertInto("learning_path").values({
      domain_id: domain.id, slug: input.slug,
    }).returning(["id", "slug"]).executeTakeFirstOrThrow();
    const version = await trx.insertInto("learning_path_version").values({
      path_id: path.id, version_num: 1, title: input.title,
      description: input.description, difficulty: input.difficulty,
      path_type: input.type,
      estimated_minutes: input.estimatedMinutes, prerequisites: input.prerequisites,
      learning_outcome: input.learningOutcome, status: input.status, created_by: actor.id,
      selection_priority: input.selection?.priority ?? 100, goal_codes: input.selection?.goalCodes ?? [],
    }).returning("id").executeTakeFirstOrThrow();
    await savePathPedagogy(trx, version.id, { prerequisiteConcepts: input.prerequisiteConcepts ?? [], objectives: input.objectives ?? [], outcomes: input.outcomes ?? [], selection: input.selection ?? { priority: 100, goalCodes: [] }, alternatives: input.alternatives ?? [] });
    await trx.insertInto("learning_path_head").values({
      path_id: path.id, current_version_id: version.id,
    }).execute();
    return path;
  });

  return getLearningPathBySlug(db, row.slug);
}

export async function updateLearningPath(
  db: Kysely<Database>,
  id: string,
  patch: LearningPathPatch,
): Promise<LearningPathDetail> {
  const existing = await db
    .selectFrom("learning_path")
    .select("slug")
    .where("id", "=", id)
    .executeTakeFirst();
  if (existing === undefined) {
    throw new NotFoundError(`No existe la ruta "${id}".`);
  }

  if (
    patch.title === undefined &&
    patch.description === undefined &&
    patch.difficulty === undefined &&
    patch.type === undefined &&
    patch.estimatedMinutes === undefined &&
    patch.prerequisites === undefined &&
    patch.learningOutcome === undefined &&
    patch.status === undefined
    && patch.prerequisiteConcepts === undefined && patch.objectives === undefined && patch.outcomes === undefined
  ) {
    throw new BadRequestError("PATCH /routes/:id necesita al menos un campo editable.");
  }

  const current = await getLearningPathBySlug(db, existing.slug);
  await createLearningPathVersion(db, id, {
    title: patch.title ?? current.title,
    description: patch.description ?? current.description,
    difficulty: patch.difficulty ?? current.difficulty,
    type: patch.type ?? current.type,
    estimatedMinutes: patch.estimatedMinutes ?? current.estimatedMinutes,
    prerequisites: patch.prerequisites ?? current.prerequisites,
    learningOutcome: patch.learningOutcome ?? current.learningOutcome,
    status: patch.status ?? current.status,
    prerequisiteConcepts: patch.prerequisiteConcepts ?? current.prerequisiteConcepts.map((item) => ({ conceptId: item.id, required: item.required })),
    objectives: patch.objectives ?? current.objectives.map((item) => ({ code: item.code, title: item.title, description: item.description, conceptIds: item.concepts.map((concept) => concept.id) })),
    outcomes: patch.outcomes ?? current.outcomes.map((item) => ({ conceptId: item.id, proficiency: item.proficiency })),
    selection: patch.selection ?? current.selection,
    alternatives: patch.alternatives ?? current.alternatives.map((item) => ({ pathId: item.pathId, relationship: item.relationship, goalCodes: item.goalCodes, rationale: item.rationale })),
    blocks: current.blocks.map((block) => ({
      position: block.position, title: block.title, intro: block.intro,
      concepts: block.concepts.map((item) => ({ conceptId: item.concept.id, role: item.role,
        context: item.context, required: item.required })),
    })),
  }, current.createdBy.id);

  return getLearningPathBySlug(db, existing.slug);
}

export async function replaceLearningPathBlocks(
  db: Kysely<Database>,
  pathId: string,
  blocks: ReplacementBlock[],
): Promise<LearningPathDetail> {
  if (blocks.length === 0) {
    throw new BadRequestError("Una ruta debe contener al menos un bloque.");
  }

  const duplicated = blocks
    .map((block) => block.position)
    .find((position, index, positions) => positions.indexOf(position) !== index);
  if (duplicated !== undefined) {
    throw new BadRequestError("La ruta contiene posiciones duplicadas.", {
      position: duplicated,
    });
  }

  const tooLong = blocks.find((block) => wordCount(block.intro) > MAX_BLOCK_INTRO_WORDS);
  if (tooLong !== undefined) {
    throw new BadRequestError("La introduccion editorial no puede superar 120 palabras.", {
      position: tooLong.position,
      words: wordCount(tooLong.intro),
    });
  }

  const emptyBlock = blocks.find((block) => block.concepts.length === 0);
  if (emptyBlock !== undefined) {
    throw new BadRequestError("Todos los bloques deben tener al menos un concepto.", {
      position: emptyBlock.position,
    });
  }

  const withoutPrimary = blocks.find(
    (block) => !block.concepts.some((concept) => concept.role === "primary"),
  );
  if (withoutPrimary !== undefined) {
    throw new BadRequestError("Todos los bloques deben tener al menos un concepto primary.", {
      position: withoutPrimary.position,
    });
  }

  const repeated = blocks.find(
    (block) =>
      new Set(block.concepts.map((concept) => concept.conceptId)).size !==
      block.concepts.length,
  );
  if (repeated !== undefined) {
    throw new BadRequestError("Un concepto no puede aparecer dos veces en el mismo bloque.", {
      position: repeated.position,
    });
  }

  const path = await getPathIdentity(db, pathId);
  const conceptIds = [
    ...new Set(blocks.flatMap((block) => block.concepts.map((concept) => concept.conceptId))),
  ];
  const concepts = await db
    .selectFrom("concept")
    .select("id")
    .where("id", "in", conceptIds)
    .execute();
  const found = new Set(concepts.map((concept) => concept.id));
  const missing = conceptIds.filter((conceptId) => !found.has(conceptId));
  if (missing.length > 0) {
    throw new NotFoundError("Uno o mas conceptos no existen.", { conceptIds: missing });
  }

  // Aqui habia una comprobacion mas: que todos los conceptos pertenecieran al
  // dominio de la ruta. **Se retira con la 0014 y es el punto del refactor**: una
  // ruta de ciberseguridad puede apoyarse en TCP sin duplicarlo, que es
  // exactamente lo que antes obligaba a tener dos TCP. Lo unico que sigue
  // comprobandose de un concepto es que exista.

  const current = await getLearningPathBySlug(db, path.slug);
  await createLearningPathVersion(db, path.id, {
    title: current.title, description: current.description, difficulty: current.difficulty,
    type: current.type,
    estimatedMinutes: current.estimatedMinutes, prerequisites: current.prerequisites,
    learningOutcome: current.learningOutcome, status: current.status, blocks,
    prerequisiteConcepts: current.prerequisiteConcepts.map((item) => ({ conceptId: item.id, required: item.required })),
    objectives: current.objectives.map((item) => ({ code: item.code, title: item.title, description: item.description, conceptIds: item.concepts.map((concept) => concept.id) })),
    outcomes: current.outcomes.map((item) => ({ conceptId: item.id, proficiency: item.proficiency })),
    selection: current.selection,
    alternatives: current.alternatives.map((item) => ({ pathId: item.pathId, relationship: item.relationship, goalCodes: item.goalCodes, rationale: item.rationale })),
  }, current.createdBy.id);

  return getLearningPathBySlug(db, path.slug);
}

export interface LearningPathVersionInput extends Partial<StructuredPathPedagogy> {
  title: string;
  description: string;
  difficulty: LearningPathDifficulty;
  type: LearningPathType;
  estimatedMinutes: number;
  prerequisites: string[];
  learningOutcome: string;
  status: LearningPathStatus;
  blocks: ReplacementBlock[];
  edges?: ReplacementPathEdge[];
}

/** Escribe una version completa y mueve el head; se usa por seed y por el merge. */
export async function createLearningPathVersion(
  db: Kysely<Database>, pathId: string, input: LearningPathVersionInput, actorId: string,
): Promise<{ versionId: string; versionNum: number; fromVersionId: string | null }> {
  return db.transaction().execute(async (trx) => {
    const head = await trx.selectFrom("learning_path_head as h")
      .innerJoin("learning_path_version as v", "v.id", "h.current_version_id")
      .select(["h.current_version_id as id", "v.version_num as versionNum", "v.status as status"])
      .where("h.path_id", "=", pathId).forUpdate().executeTakeFirst();
    const versionNum = (head?.versionNum ?? 0) + 1;
    if (head?.status === "published") {
      await trx.updateTable("learning_path_version").set({ status: "superseded" })
        .where("id", "=", head.id).execute();
    }
    const version = await trx.insertInto("learning_path_version").values({
      path_id: pathId, version_num: versionNum, title: input.title,
      description: input.description, difficulty: input.difficulty,
      path_type: input.type,
      estimated_minutes: input.estimatedMinutes, prerequisites: input.prerequisites,
      learning_outcome: input.learningOutcome, status: input.status, created_by: actorId,
      selection_priority: input.selection?.priority ?? 100, goal_codes: input.selection?.goalCodes ?? [],
    }).returning("id").executeTakeFirstOrThrow();
    await savePathPedagogy(trx, version.id, {
      prerequisiteConcepts: input.prerequisiteConcepts ?? [], objectives: input.objectives ?? [], outcomes: input.outcomes ?? [], selection: input.selection ?? { priority: 100, goalCodes: [] }, alternatives: input.alternatives ?? [],
    });
    const itemIds: string[][] = [];
    for (const block of input.blocks) {
      const inserted = await trx.insertInto("learning_path_block").values({
        path_version_id: version.id, position: block.position, title: block.title, intro: block.intro,
      }).returning("id").executeTakeFirstOrThrow();
      const savedItems = await trx.insertInto("learning_path_block_concept").values(block.concepts.map((concept, index) => ({
        learning_path_block_id: inserted.id, concept_id: concept.conceptId, role: concept.role,
        position: index + 1, context: concept.context, required: concept.required,
      }))).returning("id").execute();
      itemIds.push(savedItems.map((item) => item.id));
    }
    if ((input.edges?.length ?? 0) > 0) await trx.insertInto("learning_path_edge").values(input.edges!.map((edge) => ({
      path_version_id: version.id, source_item_id: itemIds[edge.source.block - 1]![edge.source.item - 1]!,
      target_item_id: itemIds[edge.target.block - 1]![edge.target.item - 1]!, kind: edge.kind,
      required: edge.required, label: edge.label,
    }))).execute();
    await trx.insertInto("learning_path_head").values({ path_id: pathId, current_version_id: version.id })
      .onConflict((oc) => oc.column("path_id").doUpdateSet({ current_version_id: version.id })).execute();
    return { versionId: version.id, versionNum, fromVersionId: head?.id ?? null };
  });
}
