import { Router } from "express";
import { db } from "../../db/client.js";
import { getLearningPathBySlug, LEARNING_PATH_CONCEPT_ROLES, listPublishedLearningPaths } from "../../engine/learningPaths.js";
import { BadRequestError, ConflictError } from "../../lib/errors.js";
import { handler, pathParam, requireUser } from "../middleware.js";
import { localeFromRequest } from "../../translation/locale.js";
import { PEDAGOGY_GOALS, suggestPathPedagogy } from "../../engine/pedagogySuggestions.js";
import { asObject, rejectUnknownKeys, requireEnum, requireUuid } from "../../lib/parse.js";

export const learningPathsRouter = Router();

learningPathsRouter.get("/routes/pedagogy/goals", (_req, res) => { res.json({ items: PEDAGOGY_GOALS }); });
learningPathsRouter.post("/routes/pedagogy/suggestions", handler(async (req, res) => {
  requireUser(req); const body = asObject(req.body, "body"); rejectUnknownKeys(body, ["concepts"], "body");
  if (!Array.isArray(body["concepts"]) || body["concepts"].length > 500) throw new BadRequestError('"concepts" debe ser una lista de hasta 500 usos.');
  const concepts = body["concepts"].map((raw, index) => { const item = asObject(raw, `concepts[${index}]`); rejectUnknownKeys(item, ["conceptId", "role", "required"], `concepts[${index}]`); return { conceptId: requireUuid(item["conceptId"], "conceptId"), role: requireEnum(item, "role", LEARNING_PATH_CONCEPT_ROLES), required: item["required"] !== false }; });
  res.json(await suggestPathPedagogy(db, concepts, localeFromRequest(req)));
}));

learningPathsRouter.get("/domains/:code/routes", handler(async (req, res) => {
  res.json({ items: await listPublishedLearningPaths(db, pathParam(req, "code"), localeFromRequest(req)) });
}));

learningPathsRouter.get("/routes/:slug", handler(async (req, res) => {
  res.json(await getLearningPathBySlug(db, pathParam(req, "slug"), localeFromRequest(req)));
}));

function directWriteClosed(req: Parameters<Parameters<typeof handler>[0]>[0]): never {
  requireUser(req);
  throw new ConflictError("Las rutas se crean y editan mediante propuestas create_path/edit_path.");
}

learningPathsRouter.post("/routes", handler(async (req, _res) => directWriteClosed(req)));
learningPathsRouter.patch("/routes/:id", handler(async (req, _res) => directWriteClosed(req)));
learningPathsRouter.put("/routes/:id/blocks", handler(async (req, _res) => directWriteClosed(req)));
