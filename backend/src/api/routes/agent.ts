import { Router } from "express";
import { db } from "../../db/client.js";
import { BadRequestError } from "../../lib/errors.js";
import { asObject, parsePositiveInt, rejectUnknownKeys } from "../../lib/parse.js";
import { localeFromRequest } from "../../translation/locale.js";
import { AGENT_GRAPH_MAX_DEPTH, agentSearch, exploreAgentGraph, getAgentArea, getAgentConceptContext, getAgentRoute, getAgentSpace, listAgentAreas, listAgentSpaces } from "../../engine/agentAccess.js";
import { listPublishedLearningPaths } from "../../engine/learningPaths.js";
import { listRelations } from "../../engine/relations.js";
import { handler, pathParam } from "../middleware.js";
import { selectLearningPath } from "../../engine/learningPathSelection.js";

export const agentRouter = Router();

agentRouter.use((_req, res, next) => { res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=60"); next(); });
agentRouter.get("/", (_req, res) => { res.json({
  name: "Xpansive Agent API",
  version: "v1",
  openapi: "/api/openapi.json",
  resources: ["spaces", "areas", "concepts", "routes", "search", "graph/explore", "learning-path"],
}); });
agentRouter.get("/spaces", handler(async (_req, res) => { res.json(await listAgentSpaces(db)); }));
agentRouter.get("/spaces/:code", handler(async (req, res) => { res.json(await getAgentSpace(db, pathParam(req, "code"))); }));
agentRouter.get("/areas", handler(async (req, res) => { res.json(await listAgentAreas(db, typeof req.query["space"] === "string" ? req.query["space"] : undefined)); }));
agentRouter.get("/areas/:code", handler(async (req, res) => { res.json(await getAgentArea(db, pathParam(req, "code"), localeFromRequest(req))); }));
agentRouter.get("/concepts/:id", handler(async (req, res) => { const context = await getAgentConceptContext(db, pathParam(req, "id"), localeFromRequest(req)); res.json(context.concept); }));
agentRouter.get("/concepts/:id/context", handler(async (req, res) => { res.json(await getAgentConceptContext(db, pathParam(req, "id"), localeFromRequest(req))); }));
agentRouter.get("/concepts/:id/relations", handler(async (req, res) => { res.json(await listRelations(db, { concept: pathParam(req, "id"), status: "published", limit: 500, offset: 0 })); }));
agentRouter.get("/concepts/:id/routes", handler(async (req, res) => { const context = await getAgentConceptContext(db, pathParam(req, "id"), localeFromRequest(req)); res.json({ items: context.routes, total: context.routes.length, contentLocale: context.contentLocale }); }));
agentRouter.get("/routes", handler(async (req, res) => { const area = typeof req.query["area"] === "string" ? req.query["area"] : ""; if (!area) throw new BadRequestError('El parametro "area" es obligatorio.'); res.json({ items: await listPublishedLearningPaths(db, area, localeFromRequest(req)) }); }));
agentRouter.get("/routes/:slug", handler(async (req, res) => { res.json(await getAgentRoute(db, pathParam(req, "slug"), localeFromRequest(req))); }));
agentRouter.get("/search", handler(async (req, res) => { const q = typeof req.query["q"] === "string" ? req.query["q"].trim() : ""; if (q.length < 2 || q.length > 200) throw new BadRequestError('"q" debe tener entre 2 y 200 caracteres.'); const limit = parsePositiveInt(req.query["limit"], 20, { max: 50, path: "limit" }); res.json(await agentSearch(db, q, localeFromRequest(req), limit)); }));
agentRouter.post("/graph/explore", handler(async (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=30, s-maxage=120");
  const body = asObject(req.body, "body"); rejectUnknownKeys(body, ["conceptIds", "depth", "relationTypes"], "body");
  if (!Array.isArray(body["conceptIds"]) || body["conceptIds"].length < 1 || body["conceptIds"].length > 20 || body["conceptIds"].some((v) => typeof v !== "string" || v.length > 120)) throw new BadRequestError('"conceptIds" debe contener entre 1 y 20 IDs o slugs.');
  const depth = body["depth"] === undefined ? 1 : body["depth"];
  if (!Number.isInteger(depth) || (depth as number) < 0 || (depth as number) > AGENT_GRAPH_MAX_DEPTH) throw new BadRequestError(`"depth" debe ser un entero entre 0 y ${AGENT_GRAPH_MAX_DEPTH}.`);
  const relationTypes = body["relationTypes"];
  if (relationTypes !== undefined && (!Array.isArray(relationTypes) || relationTypes.length > 30 || relationTypes.some((v) => typeof v !== "string" || v.length > 60))) throw new BadRequestError('"relationTypes" debe ser una lista de hasta 30 codigos.');
  res.json(await exploreAgentGraph(db, { conceptIds: body["conceptIds"] as string[], depth: depth as number, ...(relationTypes !== undefined ? { relationTypes: relationTypes as string[] } : {}) }, localeFromRequest(req)));
}));
agentRouter.post("/learning-path", handler(async (req, res) => {
  const body = asObject(req.body, "body"); rejectUnknownKeys(body, ["targetConceptId", "knownConceptIds", "goal"], "body");
  const targetConceptId = body["targetConceptId"];
  if (typeof targetConceptId !== "string" || targetConceptId.length > 120) throw new BadRequestError('"targetConceptId" debe ser un UUID o slug.');
  const known = body["knownConceptIds"] ?? [];
  if (!Array.isArray(known) || known.length > 500 || known.some((item) => typeof item !== "string" || item.length > 120) || new Set(known).size !== known.length) throw new BadRequestError('"knownConceptIds" debe ser una lista sin duplicados de hasta 500 UUIDs o slugs.');
  const goal = body["goal"];
  if (goal !== undefined && (typeof goal !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(goal))) throw new BadRequestError('"goal" debe ser un código slug.');
  res.json(await selectLearningPath(db, { targetConceptId, knownConceptIds: known as string[], ...(typeof goal === "string" ? { goal } : {}) }, localeFromRequest(req)));
}));
