/**
 * Lectura del grafo de conceptos.
 *
 * Regla que no se rompe: el estado vigente se lee SIEMPRE por
 * concept_head -> concept_version. Nunca por proposal.payload, que es entrada
 * efimera. Las versiones antiguas quedan como historia inmutable y solo se
 * consultan explicitamente.
 */
import { sql, type Kysely } from "kysely";
import { NotFoundError } from "../lib/errors.js";
import { getAdjacentRelations, type AdjacentRelation } from "./relations.js";
import type { Database, EntityStatus } from "../db/schema.js";

export interface DomainRef {
  id: string;
  code: string;
  name: string;
}

export interface ConceptKindRef {
  id: string;
  code: string;
  label: string;
  /** true si es una clasificacion generica del motor (domain_id NULL). */
  generic: boolean;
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
}

export interface ConceptDetail extends ConceptSummary {
  body: string | null;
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

export async function getDomainByCode(
  db: Kysely<Database>,
  code: string,
): Promise<DomainRef> {
  const domain = await db
    .selectFrom("domain")
    .select(["id", "code", "name"])
    .where("code", "=", code)
    .executeTakeFirst();

  if (domain === undefined) {
    throw new NotFoundError(`No existe el dominio "${code}".`);
  }
  return domain;
}

/**
 * Resuelve el codigo de una clasificacion dentro de un dominio. Acepta las
 * genericas del motor (domain_id NULL) y las propias del dominio, igual que el
 * trigger check_concept_kind_domain.
 */
export async function findConceptKindByCode(
  db: Kysely<Database>,
  domainId: string,
  code: string,
): Promise<ConceptKindRef | undefined> {
  const row = await db
    .selectFrom("concept_kind")
    .select(["id", "code", "label", "domain_id"])
    .where("code", "=", code)
    .where((eb) =>
      eb.or([eb("domain_id", "is", null), eb("domain_id", "=", domainId)]),
    )
    // Si un dominio redefine un codigo generico, gana el del dominio.
    .orderBy("domain_id", "asc")
    .executeTakeFirst();

  if (row === undefined) return undefined;
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    generic: row.domain_id === null,
  };
}

export async function listConceptKinds(
  db: Kysely<Database>,
  domainId: string,
): Promise<ConceptKindRef[]> {
  const rows = await db
    .selectFrom("concept_kind")
    .select(["id", "code", "label", "domain_id"])
    .where((eb) =>
      eb.or([eb("domain_id", "is", null), eb("domain_id", "=", domainId)]),
    )
    .orderBy("code", "asc")
    .execute();

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    label: row.label,
    generic: row.domain_id === null,
  }));
}

export interface ListConceptsOptions {
  /** Filtra por codigo de clasificacion. */
  kind?: string;
  /** Busqueda por nombre, slug o alias. */
  q?: string;
  /** Por defecto solo `published`; el explorador no deberia ver borradores. */
  status?: EntityStatus;
  limit: number;
  offset: number;
}

export interface ListConceptsResult {
  total: number;
  items: ConceptSummary[];
}

export async function listConcepts(
  db: Kysely<Database>,
  domainId: string,
  options: ListConceptsOptions,
): Promise<ListConceptsResult> {
  const base = db
    .selectFrom("concept as c")
    .innerJoin("concept_head as h", "h.concept_id", "c.id")
    .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
    .leftJoin("concept_kind as ck", "ck.id", "cv.kind_id")
    .where("c.domain_id", "=", domainId)
    .$if(options.status !== undefined, (qb) =>
      qb.where("cv.status", "=", options.status!),
    )
    .$if(options.kind !== undefined, (qb) => qb.where("ck.code", "=", options.kind!))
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

  return {
    total: Number(total),
    items: items.map(toConceptSummary),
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

/** Identidad de un concepto por slug dentro de un dominio. */
export async function findConceptBySlug(
  db: Kysely<Database>,
  domainId: string,
  slug: string,
): Promise<{ id: string; slug: string } | undefined> {
  return db
    .selectFrom("concept")
    .select(["id", "slug"])
    .where("domain_id", "=", domainId)
    .where("slug", "=", slug)
    .executeTakeFirst();
}

export interface CurrentConceptVersion {
  conceptId: string;
  domainId: string;
  slug: string;
  versionId: string;
  versionNum: number;
  kindId: string | null;
  name: string;
  aliases: string[];
  summary: string | null;
  body: string | null;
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
      "c.domain_id as domainId",
      "c.slug as slug",
      "cv.id as versionId",
      "cv.version_num as versionNum",
      "cv.kind_id as kindId",
      "cv.name as name",
      "cv.aliases as aliases",
      "cv.summary as summary",
      "cv.body as body",
      "cv.status as status",
    ])
    .where("c.id", "=", conceptId)
    .executeTakeFirst();

  return row;
}

export async function getConceptDetail(
  db: Kysely<Database>,
  domainId: string,
  slug: string,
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
      "cv.status as status",
      "cv.version_num as versionNum",
      "cv.created_at as createdAt",
      "u.id as authorId",
      "u.username as authorUsername",
      "ck.code as kindCode",
      "ck.label as kindLabel",
    ])
    .where("c.domain_id", "=", domainId)
    .where("c.slug", "=", slug)
    .executeTakeFirst();

  if (row === undefined) {
    throw new NotFoundError(`No existe el concepto "${slug}" en este dominio.`);
  }

  const [sources, counted, relations] = await Promise.all([
    getSourcesForConceptVersion(db, row.versionId),
    db
      .selectFrom("concept_version")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .where("concept_id", "=", row.id)
      .executeTakeFirstOrThrow(),
    getAdjacentRelations(db, row.id),
  ]);

  return {
    ...toConceptSummary(row),
    body: row.body,
    versionId: row.versionId,
    createdAt: new Date(row.createdAt as unknown as string).toISOString(),
    createdBy: { id: row.authorId, username: row.authorUsername },
    sources,
    versionCount: Number(counted.total),
    relations,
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
  domainId: string,
  slug: string,
): Promise<ConceptVersionHistoryEntry[]> {
  const concept = await findConceptBySlug(db, domainId, slug);
  if (concept === undefined) {
    throw new NotFoundError(`No existe el concepto "${slug}" en este dominio.`);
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
