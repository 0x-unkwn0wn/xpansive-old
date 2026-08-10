/**
 * Lectura del catalogo de conceptos. Publico: explorar no exige identidad.
 *
 * **Las rutas son globales desde la 0014** (`/concepts/tcp`, no
 * `/domains/cs/concepts/tcp`). No es cosmetica: la URL anterior afirmaba que TCP
 * era de informatica, y esa afirmacion es justo la que el refactor retira. Un
 * dominio se puede seguir usando como LENTE con `?usedByDomain=sec`, que filtra
 * por las rutas que lo estudian — un filtro, no una pertenencia.
 *
 * Todo sale del estado vigente (concept_head -> concept_version).
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import {
  getConceptDetail,
  listConceptVersions,
  listConcepts,
} from "../../engine/concepts.js";
import type { EntityStatus } from "../../db/schema.js";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { parsePositiveInt } from "../../lib/parse.js";
import { handler, pathParam, requireUser } from "../middleware.js";
import { rememberGlossaryTerm } from "../../translation/glossary.js";
import { localeFromRequest } from "../../translation/locale.js";
import { rememberTranslation } from "../../translation/memory.js";

export const conceptsRouter = Router();

const READABLE_STATUSES: readonly EntityStatus[] = ["published", "deprecated"];

function parseStatus(raw: unknown): EntityStatus | undefined {
  if (raw === undefined || raw === "") return "published";
  if (raw === "all") return undefined;
  if (typeof raw === "string" && (READABLE_STATUSES as readonly string[]).includes(raw)) {
    return raw as EntityStatus;
  }
  throw new BadRequestError(
    `"status" debe ser uno de: ${READABLE_STATUSES.join(", ")}, all.`,
    { received: raw },
  );
}

function optionalQuery(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

conceptsRouter.get(
  "/concepts",
  handler(async (req, res) => {
    const limit = parsePositiveInt(req.query["limit"], 100, { max: 500, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;
    const q = optionalQuery(req.query["q"]);
    const kind = optionalQuery(req.query["kind"]);
    const usedByDomain = optionalQuery(req.query["usedByDomain"]);
    const knowledgeSpace = optionalQuery(req.query["knowledgeSpace"]);
    const status = parseStatus(req.query["status"]);

    res.json(
      await listConcepts(db, {
        locale: localeFromRequest(req),
        limit,
        offset,
        ...(q !== undefined ? { q } : {}),
        ...(kind !== undefined ? { kind } : {}),
        ...(usedByDomain !== undefined ? { usedByDomain } : {}),
        ...(knowledgeSpace !== undefined ? { knowledgeSpace } : {}),
        ...(status !== undefined ? { status } : {}),
      }),
    );
  }),
);

conceptsRouter.patch(
  "/concepts/:slug/translations/:locale",
  handler(async (req, res) => {
    const actor = requireUser(req);
    if (actor.role === "contributor") throw new ForbiddenError("Corregir traducciones exige rol reviewer o admin.");
    const locale = pathParam(req, "locale");
    if (locale !== "en") throw new BadRequestError('Solo se admite la traduccion "en".', { received: locale });
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (name === "" || name.length > 200) throw new BadRequestError('"name" debe tener entre 1 y 200 caracteres.');
    const current = await db.selectFrom("concept as c").innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id").select(["cv.id as versionId", "cv.aliases", "cv.summary", "cv.name as sourceName"])
      .where("c.slug", "=", pathParam(req, "slug")).executeTakeFirst();
    if (!current) throw new NotFoundError("El concepto no existe.");
    const existing = await db.selectFrom("concept_version_translation").selectAll().where("concept_version_id", "=", current.versionId).where("locale", "=", locale).executeTakeFirst();
    const manualFields = [...new Set([...(existing?.manual_fields ?? []), "name"])];
    await db.insertInto("concept_version_translation").values({ concept_version_id: current.versionId, locale, name,
      aliases: existing?.aliases ?? current.aliases, summary: existing?.summary ?? current.summary, body: existing?.body ?? null,
      status: "manual", source_hash: existing?.source_hash ?? "manual", translated_by: actor.username, manually_edited: true, manual_fields: manualFields })
      .onConflict((oc) => oc.columns(["concept_version_id", "locale"]).doUpdateSet({ name, status: "manual", translated_by: actor.username, manually_edited: true, manual_fields: manualFields, updated_at: new Date() })).execute();
    // El nombre de un concepto es el caso mas claro de par terminologico
    // reutilizable: dos palabras, sin frase alrededor y firmado por una persona.
    // Por eso alimenta glosario Y memoria, y por eso NO se hace lo mismo con la
    // edicion de un resumen o un cuerpo — convertir una frase entera en regla
    // global es como el glosario acaba contaminando textos que no vienen a cuento.
    await rememberGlossaryTerm(db, {
      sourceLocale: "es", targetLocale: locale,
      sourceText: current.sourceName, targetText: name, updatedBy: actor.id,
    });
    await rememberTranslation(db, {
      sourceLocale: "es", targetLocale: locale, field: "name",
      sourceText: current.sourceName, targetText: name, status: "manual", createdBy: actor.id,
    });
    res.json({ name, locale, status: "manual" });
  }),
);

/** Contenido automático sin publicar, visible únicamente en el flujo editorial. */
conceptsRouter.get(
  "/concepts/:slug/translations/:locale",
  handler(async (req, res) => {
    const actor = requireUser(req);
    if (actor.role === "contributor") throw new ForbiddenError("Revisar traducciones exige rol reviewer o admin.");
    const locale = pathParam(req, "locale");
    if (locale !== "en") throw new BadRequestError('Solo se admite la traduccion "en".');
    const row = await db.selectFrom("concept as c")
      .innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version_translation as t", "t.concept_version_id", "h.current_version_id")
      .select(["c.slug", "t.name", "t.aliases", "t.summary", "t.body", "t.status", "t.quality_flags as qualityFlags"])
      .where("c.slug", "=", pathParam(req, "slug")).where("t.locale", "=", locale).executeTakeFirst();
    if (row === undefined) throw new NotFoundError("El concepto no tiene traduccion inglesa.");
    res.json(row);
  }),
);

/** Bandeja editorial de traducciones que la validación no permite publicar. */
conceptsRouter.get(
  "/translations/review",
  handler(async (req, res) => {
    const actor = requireUser(req);
    if (actor.role === "contributor") throw new ForbiddenError("Revisar traducciones exige rol reviewer o admin.");
    const rows = await db.selectFrom("concept_version_translation as t")
      .innerJoin("concept_head as h", "h.current_version_id", "t.concept_version_id")
      .innerJoin("concept as c", "c.id", "h.concept_id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
      .select(["c.slug", "cv.name as sourceName", "t.name", "t.quality_flags as qualityFlags", "t.updated_at as updatedAt"])
      .where("t.locale", "=", "en").where("t.status", "=", "needs_review")
      .orderBy("t.updated_at", "desc").execute();
    res.json({ items: rows, total: rows.length });
  }),
);

/** Acepta una traduccion retenida y la incorpora al contenido publicado. */
conceptsRouter.post(
  "/concepts/:slug/translations/:locale/approve",
  handler(async (req, res) => {
    const actor = requireUser(req);
    if (actor.role === "contributor") throw new ForbiddenError("Aprobar traducciones exige rol reviewer o admin.");
    const locale = pathParam(req, "locale");
    if (locale !== "en") throw new BadRequestError('Solo se admite la traduccion "en".', { received: locale });

    const translation = await db.selectFrom("concept as c")
      .innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
      .innerJoin("concept_version_translation as t", "t.concept_version_id", "cv.id")
      .select(["cv.id as versionId", "cv.name as sourceName", "t.name", "t.status"])
      .where("c.slug", "=", pathParam(req, "slug"))
      .where("t.locale", "=", locale)
      .executeTakeFirst();
    if (translation === undefined) throw new NotFoundError("El concepto no tiene traduccion inglesa.");
    if (translation.status !== "needs_review") {
      throw new BadRequestError("Solo se pueden aprobar traducciones pendientes de revision.", { status: translation.status });
    }

    await db.updateTable("concept_version_translation")
      .set({ status: "reviewed", translated_by: actor.username, updated_at: new Date() })
      .where("concept_version_id", "=", translation.versionId)
      .where("locale", "=", locale)
      .executeTakeFirstOrThrow();
    await rememberTranslation(db, {
      sourceLocale: "es", targetLocale: locale, field: "name",
      sourceText: translation.sourceName, targetText: translation.name, status: "reviewed", createdBy: actor.id,
    });
    res.json({ locale, status: "reviewed" });
  }),
);

conceptsRouter.get(
  "/concepts/:slug",
  handler(async (req, res) => {
    res.json(await getConceptDetail(db, pathParam(req, "slug"), localeFromRequest(req)));
  }),
);

/** Historia completa de un concepto: para ver que el versionado es real. */
conceptsRouter.get(
  "/concepts/:slug/versions",
  handler(async (req, res) => {
    requireUser(req);
    res.json({ items: await listConceptVersions(db, pathParam(req, "slug")) });
  }),
);
