/**
 * Lectura del grafo de conceptos.
 *
 * Regla que no se rompe: el estado vigente se lee SIEMPRE por
 * concept_head -> concept_version. Nunca por proposal.payload, que es entrada
 * efimera. Las versiones antiguas quedan como historia inmutable y solo se
 * consultan explicitamente.
 *
 * Desde la 0024 un concepto pertenece a un espacio de conocimiento, pero no a
 * un área. Las áreas del mismo espacio comparten catálogo; espacios distintos
 * se consultan por separado con `knowledgeSpace`.
 */
import { sql, type Kysely } from "kysely";
import { resolveBody } from "../content/contentStore.js";
import { ConflictError, NotFoundError } from "../lib/errors.js";
import { getConceptUsage, type ConceptUsage } from "./learningPaths.js";
import { getAdjacentRelations, type AdjacentRelation } from "./relations.js";
import type { Database, EntityStatus, TranslationStatus } from "../db/schema.js";
import type { SupportedLocale } from "../translation/locale.js";
import { LABEL_TRANSLATION_STATUSES, READABLE_TRANSLATION_STATUSES } from "../translation/status.js";

export interface ConceptKindRef {
  id: string;
  code: string;
  label: string;
}

export interface SourceRef {
  id: string;
  title: string;
  url: string | null;
  citation: string | null;
  sourceType: string;
  /** Nota de la evidencia que vincula esta fuente con la version. */
  note: string | null;
}

export interface ConceptSummary {
  id: string;
  slug: string;
  name: string;
  aliases: string[];
  summary: string | null;
  status: EntityStatus;
  versionNum: number;
  kind: { code: string; label: string } | null;
  contentLocale?: SupportedLocale;
  translationFallback?: boolean;
}

export interface ConceptDetail extends ConceptSummary {
  body: string | null;
  /**
   * Estado de la traduccion servida, cuando se lee en un locale traducido.
   * La interfaz lo necesita para poder decir que una correccion humana NO la va
   * a pisar el worker: sin eso, quien corrige no tiene forma de saber si su
   * trabajo sobrevive a la siguiente regeneracion.
   */
  translationStatus?: TranslationStatus;
  versionId: string;
  createdAt: string;
  createdBy: { id: string; username: string };
  sources: SourceRef[];
  /** Numero total de versiones, incluida la vigente. */
  versionCount: number;
  /**
   * Aristas publicadas en las que participa, en ambas direcciones. Es lo que la
   * vista articulo necesita para mostrar "requiere / es requerido por" sin
   * pedir el grafo entero.
   */
  relations: AdjacentRelation[];
  /**
   * Rutas que usan este concepto, con el contexto que cada una le da. Es la
   * respuesta a "de que area es TCP" ahora que no lo dice ninguna columna: de
   * las que lo estudian. Sale ordenada por dominio y ruta.
   */
  usedIn: ConceptUsage[];
}

export interface ConceptVersionHistoryEntry {
  versionId: string;
  versionNum: number;
  name: string;
  status: EntityStatus;
  kind: { code: string; label: string } | null;
  createdAt: string;
  createdBy: { id: string; username: string };
  isCurrent: boolean;
}

/**
 * Resuelve el codigo de una clasificacion. Global desde la 0014: ya no se
 * resuelve "dentro de un dominio" porque el concepto que va a clasificar no
 * esta en ninguno.
 */
export async function findConceptKindByCode(
  db: Kysely<Database>,
  code: string,
): Promise<ConceptKindRef | undefined> {
  const row = await db
    .selectFrom("concept_kind")
    .select(["id", "code", "label"])
    .where("code", "=", code)
    .executeTakeFirst();
  return row;
}

export async function listConceptKinds(
  db: Kysely<Database>,
): Promise<ConceptKindRef[]> {
  return db
    .selectFrom("concept_kind")
    .select(["id", "code", "label"])
    .orderBy("code", "asc")
    .execute();
}

/**
 * Declara una clasificacion nueva ("vulnerabilidad", "ataque"...).
 *
 * Es administracion, no contenido: una clasificacion no afirma nada sobre el
 * mundo, solo organiza. Por eso no pasa por el flujo de propuestas, igual que el
 * alta de un dominio o de una cuenta.
 *
 * Hasta la 0014 esto declaraba una clasificacion **propia de un dominio**, para
 * no colar como universal algo que solo valia en un area. Esa cautela se quedo
 * sin sujeto: si los conceptos son globales, una clasificacion que no se pudiera
 * aplicar a cualquiera de ellos no se podria aplicar a ninguno. Lo que sustituye
 * a aquella frontera es editorial, no tecnica — quien declare "vulnerabilidad"
 * esta ampliando el vocabulario de todo el catalogo y deberia saberlo.
 */
export async function createConceptKind(
  db: Kysely<Database>,
  input: { code: string; label: string },
): Promise<ConceptKindRef> {
  const clash = await findConceptKindByCode(db, input.code);
  if (clash !== undefined) {
    throw new ConflictError(
      `Ya existe una clasificacion "${input.code}" ("${clash.label}").`,
      { code: input.code, conceptKindId: clash.id },
    );
  }

  return db
    .insertInto("concept_kind")
    .values({ code: input.code, label: input.label })
    .returning(["id", "code", "label"])
    .executeTakeFirstOrThrow();
}

export interface ListConceptsOptions {
  /** Catálogo superior al que pertenecen los conceptos. */
  knowledgeSpace?: string;
  locale?: SupportedLocale;
  /** Filtra por codigo de clasificacion. */
  kind?: string;
  /** Busqueda por nombre, slug o alias. */
  q?: string;
  /** Por defecto solo `published`; el explorador no deberia ver borradores. */
  status?: EntityStatus;
  /**
   * Acota a los conceptos que usa alguna ruta de este dominio. Es una LENTE
   * sobre el catalogo global, no una pertenencia: el mismo concepto aparece
   * bajo todos los dominios que lo estudian.
   */
  usedByDomain?: string;
  limit: number;
  offset: number;
}

export interface ListConceptsResult {
  total: number;
  items: ConceptSummary[];
}

export async function listConcepts(
  db: Kysely<Database>,
  options: ListConceptsOptions,
): Promise<ListConceptsResult> {
  const base = db
    .selectFrom("concept as c")
    .innerJoin("concept_head as h", "h.concept_id", "c.id")
    .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
    .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
    .$if(options.knowledgeSpace !== undefined, (qb) => qb
      .innerJoin("knowledge_space as ks", "ks.id", "c.knowledge_space_id")
      .where("ks.code", "=", options.knowledgeSpace!))
    .$if(options.status !== undefined, (qb) =>
      qb.where("cv.status", "=", options.status!),
    )
    .$if(options.kind !== undefined, (qb) => qb.where("ck.code", "=", options.kind!))
    .$if(options.usedByDomain !== undefined, (qb) =>
      // EXISTS y no JOIN: un concepto usado por tres rutas del dominio debe
      // aparecer una vez, no tres.
      qb.where((eb) =>
        eb.exists(
          eb
            .selectFrom("learning_path_block_concept as lpbc")
            .innerJoin("learning_path_block as lpb", "lpb.id", "lpbc.learning_path_block_id")
    .innerJoin("learning_path_version as lpv", "lpv.id", "lpb.path_version_id")
    .innerJoin("learning_path_head as lph", (join) => join.onRef("lph.path_id", "=", "lpv.path_id").onRef("lph.current_version_id", "=", "lpv.id"))
    .innerJoin("learning_path as lp", "lp.id", "lpv.path_id")
            .innerJoin("domain as d", "d.id", "lp.domain_id")
            .select("lpbc.id")
            .whereRef("lpbc.concept_id", "=", "c.id")
            .where("d.code", "=", options.usedByDomain!),
        ),
      ),
    )
    .$if(options.q !== undefined, (qb) => {
      const needle = `%${options.q!.toLowerCase()}%`;
      // aliases es TEXT[]: hay que buscar dentro de sus elementos, de ahi el
      // unnest. Se escribe en SQL directo porque expresarlo con el constructor
      // de Kysely no lo hace mas claro.
      return qb.where(
        sql<boolean>`(
          lower(cv.name) LIKE ${needle}
          OR lower(c.slug) LIKE ${needle}
          OR EXISTS (
            SELECT 1 FROM unnest(cv.aliases) AS alias
            WHERE lower(alias) LIKE ${needle}
          )
          OR EXISTS (
            SELECT 1 FROM concept_version_translation cvt
            WHERE cvt.concept_version_id = cv.id AND cvt.locale = ${options.locale ?? "es"}
              AND (lower(cvt.name) LIKE ${needle} OR EXISTS (
                SELECT 1 FROM unnest(cvt.aliases) AS alias WHERE lower(alias) LIKE ${needle}
              ))
          )
        )`,
      );
    });

  const { total } = await base
    .select((eb) => eb.fn.countAll<number>().as("total"))
    .executeTakeFirstOrThrow();

  const items = await base
    .select([
      "c.id as id",
      "c.slug as slug",
      "cv.name as name",
      "cv.aliases as aliases",
      "cv.summary as summary",
      "cv.status as status",
      "cv.version_num as versionNum",
      "ck.code as kindCode",
      "ck.label as kindLabel",
    ])
    .orderBy("cv.name", "asc")
    .limit(options.limit)
    .offset(options.offset)
    .execute();

  const locale = options.locale ?? "es";
  const translations = locale === "es" || items.length === 0 ? [] : await db
    .selectFrom("concept_version_translation as cvt")
    .innerJoin("concept_head as h", "h.current_version_id", "cvt.concept_version_id")
    .select(["h.concept_id as conceptId", "cvt.name", "cvt.aliases", "cvt.summary"])
    .where("h.concept_id", "in", items.map((item) => item.id)).where("cvt.locale", "=", locale)
    .where("cvt.status", "in", LABEL_TRANSLATION_STATUSES).execute();
  const translatedById = new Map(translations.map((item) => [item.conceptId, item]));
  return {
    total: Number(total),
    items: items.map((row) => {
      const item = toConceptSummary(row); const translated = translatedById.get(item.id);
      return translated ? { ...item, name: translated.name, aliases: translated.aliases, summary: translated.summary, contentLocale: locale, translationFallback: false }
        : { ...item, contentLocale: "es" as const, translationFallback: locale !== "es" };
    }),
  };
}

interface ConceptSummaryRow {
  id: string;
  slug: string;
  name: string;
  aliases: string[];
  summary: string | null;
  status: EntityStatus;
  versionNum: number;
  kindCode: string | null;
  kindLabel: string | null;
}

function toConceptSummary(row: ConceptSummaryRow): ConceptSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    aliases: row.aliases,
    summary: row.summary,
    status: row.status,
    versionNum: row.versionNum,
    kind:
      row.kindCode !== null && row.kindLabel !== null
        ? { code: row.kindCode, label: row.kindLabel }
        : null,
  };
}

/** Identidad de un concepto por su slug, que es unico en todo el catalogo. */
export async function findConceptBySlug(
  db: Kysely<Database>,
  slug: string,
): Promise<{ id: string; slug: string; knowledgeSpace: string } | undefined> {
  return db
    .selectFrom("concept as c")
    .innerJoin("knowledge_space as ks", "ks.id", "c.knowledge_space_id")
    .select(["c.id as id", "c.slug as slug", "ks.code as knowledgeSpace"])
    .where("c.slug", "=", slug)
    .executeTakeFirst();
}

export interface CurrentConceptVersion {
  conceptId: string;
  slug: string;
  versionId: string;
  versionNum: number;
  kindId: string | null;
  name: string;
  aliases: string[];
  summary: string | null;
  body: string | null;
  contentHash: string | null;
  status: EntityStatus;
}

/**
 * Version vigente de un concepto segun su head. Devuelve undefined si el
 * concepto no existe o si su identidad existe pero todavia no tiene head (estado
 * que el merge nunca deja, pero que conviene tratar sin reventar).
 */
export async function getCurrentVersion(
  db: Kysely<Database>,
  conceptId: string,
): Promise<CurrentConceptVersion | undefined> {
  const row = await db
    .selectFrom("concept as c")
    .innerJoin("concept_head as h", "h.concept_id", "c.id")
    .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
    .select([
      "c.id as conceptId",
      "c.slug as slug",
      "cv.id as versionId",
      "cv.version_num as versionNum",
      "cv.kind_id as kindId",
      "cv.name as name",
      "cv.aliases as aliases",
      "cv.summary as summary",
      "cv.body as body",
      "cv.content_hash as contentHash",
      "cv.status as status",
    ])
    .where("c.id", "=", conceptId)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  return { ...row, body: await resolveBody(db, row.body, row.contentHash) };
}

export async function getConceptDetail(
  db: Kysely<Database>,
  slug: string,
  locale: SupportedLocale = "es",
): Promise<ConceptDetail> {
  const row = await db
    .selectFrom("concept as c")
    .innerJoin("concept_head as h", "h.concept_id", "c.id")
    .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
    .innerJoin("app_user as u", "u.id", "cv.created_by")
    .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
    .select([
      "c.id as id",
      "c.slug as slug",
      "cv.id as versionId",
      "cv.name as name",
      "cv.aliases as aliases",
      "cv.summary as summary",
      "cv.body as body",
      "cv.content_hash as contentHash",
      "cv.status as status",
      "cv.version_num as versionNum",
      "cv.created_at as createdAt",
      "u.id as authorId",
      "u.username as authorUsername",
      "ck.code as kindCode",
      "ck.label as kindLabel",
    ])
    .where("c.slug", "=", slug)
    .executeTakeFirst();

  if (row === undefined) {
    throw new NotFoundError(`No existe el concepto "${slug}".`);
  }

  const [sources, counted, relations, usedIn] = await Promise.all([
    getSourcesForConceptVersion(db, row.versionId),
    db
      .selectFrom("concept_version")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .where("concept_id", "=", row.id)
      .executeTakeFirstOrThrow(),
    getAdjacentRelations(db, row.id, locale),
    getConceptUsage(db, row.id, locale),
  ]);

  // Se consulta también `needs_review`: no se sirve su contenido, pero ocultar
  // su estado hacía que la interfaz afirmase falsamente que seguía generándose.
  const translationRecord = locale === "es" ? undefined : await db.selectFrom("concept_version_translation")
    .select(["name", "aliases", "summary", "body", "status"]).where("concept_version_id", "=", row.versionId)
    .where("locale", "=", locale).executeTakeFirst();
  const translation = translationRecord !== undefined && READABLE_TRANSLATION_STATUSES.includes(translationRecord.status)
    ? translationRecord
    : undefined;
  return {
    ...toConceptSummary(row),
    ...(translation ? { name: translation.name, aliases: translation.aliases, summary: translation.summary } : {}),
    ...(translationRecord === undefined ? {} : { translationStatus: translationRecord.status }),
    body: translation?.body ?? await resolveBody(db, row.body, row.contentHash),
    contentLocale: translation ? locale : "es",
    translationFallback: locale !== "es" && translation === undefined,
    versionId: row.versionId,
    createdAt: new Date(row.createdAt as unknown as string).toISOString(),
    createdBy: { id: row.authorId, username: row.authorUsername },
    sources,
    versionCount: Number(counted.total),
    relations,
    usedIn,
  };
}

export async function getSourcesForConceptVersion(
  db: Kysely<Database>,
  conceptVersionId: string,
): Promise<SourceRef[]> {
  const rows = await db
    .selectFrom("evidence as e")
    .innerJoin("source as s", "s.id", "e.source_id")
    .select([
      "s.id as id",
      "s.title as title",
      "s.url as url",
      "s.citation as citation",
      "s.source_type as sourceType",
      "e.note as note",
    ])
    .where("e.concept_version_id", "=", conceptVersionId)
    .orderBy("s.title", "asc")
    .execute();

  return rows;
}

export async function listConceptVersions(
  db: Kysely<Database>,
  slug: string,
): Promise<ConceptVersionHistoryEntry[]> {
  const concept = await findConceptBySlug(db, slug);
  if (concept === undefined) {
    throw new NotFoundError(`No existe el concepto "${slug}".`);
  }

  const rows = await db
    .selectFrom("concept_version as cv")
    .innerJoin("app_user as u", "u.id", "cv.created_by")
    .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
    .leftJoin("concept_head as h", "h.current_version_id", "cv.id")
    .select([
      "cv.id as versionId",
      "cv.version_num as versionNum",
      "cv.name as name",
      "cv.status as status",
      "cv.created_at as createdAt",
      "u.id as authorId",
      "u.username as authorUsername",
      "ck.code as kindCode",
      "ck.label as kindLabel",
      "h.concept_id as headConceptId",
    ])
    .where("cv.concept_id", "=", concept.id)
    .orderBy("cv.version_num", "desc")
    .execute();

  return rows.map((row) => ({
    versionId: row.versionId,
    versionNum: row.versionNum,
    name: row.name,
    status: row.status,
    kind:
      row.kindCode !== null && row.kindLabel !== null
        ? { code: row.kindCode, label: row.kindLabel }
        : null,
    createdAt: new Date(row.createdAt as unknown as string).toISOString(),
    createdBy: { id: row.authorId, username: row.authorUsername },
    isCurrent: row.headConceptId !== null,
  }));
}
