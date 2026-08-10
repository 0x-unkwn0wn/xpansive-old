import { Router } from "express";
import { db } from "../../db/client.js";
import { searchPublishedConcepts } from "../../engine/search.js";
import { ADAPTIVE_MAX_IDS, buildAdaptivePath } from "../../graph/adaptivePath.js";
import { loadGraphSnapshot } from "../../graph/snapshot.js";
import { BadRequestError, NotFoundError } from "../../lib/errors.js";
import { parsePositiveInt } from "../../lib/parse.js";
import { localeFromRequest } from "../../translation/locale.js";
import { handler } from "../middleware.js";

export const discoveryRouter = Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

discoveryRouter.get("/search", handler(async (req, res) => {
  const q = typeof req.query["q"] === "string" ? req.query["q"].trim() : "";
  if (q.length < 2 || q.length > 200) throw new BadRequestError('"q" debe tener entre 2 y 200 caracteres.');
  const limit = parsePositiveInt(req.query["limit"], 20, { max: 50, path: "limit" });
  const page = parsePositiveInt(req.query["page"], 1, { max: 10_000, path: "page" });
  res.json(await searchPublishedConcepts(db, { q, locale: localeFromRequest(req), limit, offset: (page - 1) * limit,
    ...(typeof req.query["space"] === "string" ? { space: req.query["space"] } : {}),
    ...(typeof req.query["domain"] === "string" ? { domain: req.query["domain"] } : {}) }));
}));

function ids(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || value.length > ADAPTIVE_MAX_IDS || value.some((id) => typeof id !== "string" || !UUID_RE.test(id))) throw new BadRequestError(`"${name}" debe ser una lista de hasta ${ADAPTIVE_MAX_IDS} UUIDs.`);
  if (new Set(value).size !== value.length) throw new BadRequestError(`"${name}" no admite duplicados.`);
  return value as string[];
}

discoveryRouter.post("/adaptive-path", handler(async (req, res) => {
  const targetConceptId = req.body?.targetConceptId;
  if (typeof targetConceptId !== "string" || !UUID_RE.test(targetConceptId)) throw new BadRequestError('"targetConceptId" debe ser un UUID.');
  const understood = ids(req.body?.understoodConceptIds ?? [], "understoodConceptIds");
  const learning = ids(req.body?.learningConceptIds ?? [], "learningConceptIds");
  const snapshot = await loadGraphSnapshot(db, localeFromRequest(req));
  if (!snapshot.conceptById.has(targetConceptId)) throw new NotFoundError("El concepto objetivo no existe o no está publicado.");
  const unknown = [...understood, ...learning].filter((id) => !snapshot.conceptById.has(id));
  if (unknown.length > 0) throw new BadRequestError("Hay conceptos locales inexistentes o no publicados.", { conceptIds: unknown });
  const result = buildAdaptivePath(snapshot, targetConceptId, new Set(understood), new Set(learning));
  res.json({ revision: snapshot.revision, target: result.target, steps: result.steps, cycles: result.cycles, truncated: result.truncated });
}));

discoveryRouter.post("/concepts/resolve", handler(async (req, res) => {
  const conceptIds = ids(req.body?.conceptIds ?? [], "conceptIds");
  if (conceptIds.length === 0) { res.json({ items: [] }); return; }
  const snapshot = await loadGraphSnapshot(db, localeFromRequest(req));
  res.json({ items: conceptIds.flatMap((id) => {
    const concept = snapshot.conceptById.get(id);
    return concept === undefined ? [] : [{ id: concept.id, slug: concept.slug, name: concept.name, knowledgeSpace: concept.knowledgeSpace }];
  }) });
}));

discoveryRouter.post("/routes/resolve", handler(async (req, res) => {
  const routeIds = ids(req.body?.routeIds ?? [], "routeIds");
  if (routeIds.length === 0) { res.json({ items: [] }); return; }
  const rows = await db.selectFrom("learning_path as lp")
    .innerJoin("learning_path_head as lph", "lph.path_id", "lp.id")
    .innerJoin("learning_path_version as lpv", "lpv.id", "lph.current_version_id")
    .innerJoin("domain as d", "d.id", "lp.domain_id")
    .select(["lp.id", "lp.slug", "lpv.title", "d.code as domainCode", "d.name as domainName"])
    .where("lp.id", "in", routeIds).where("lpv.status", "=", "published").execute();
  const concepts = await db.selectFrom("learning_path_block_concept as lpbc")
    .innerJoin("learning_path_block as lpb", "lpb.id", "lpbc.learning_path_block_id")
    .innerJoin("learning_path_version as lpv", "lpv.id", "lpb.path_version_id")
    .innerJoin("learning_path_head as lph", (join) => join.onRef("lph.path_id", "=", "lpv.path_id").onRef("lph.current_version_id", "=", "lpv.id"))
    .select(["lpv.path_id as routeId", "lpbc.concept_id as conceptId", "lpbc.required"])
    .where("lpv.path_id", "in", routeIds).execute();
  res.json({ items: routeIds.flatMap((id) => { const route = rows.find((row) => row.id === id); return route === undefined ? [] : [{ id: route.id, slug: route.slug, title: route.title, domain: { code: route.domainCode, name: route.domainName }, conceptIds: [...new Set(concepts.filter((item) => item.routeId === id && item.required).map((item) => item.conceptId))] }]; }) });
}));
