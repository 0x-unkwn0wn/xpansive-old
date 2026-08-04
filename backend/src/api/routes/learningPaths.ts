import { Router } from "express";
import { db } from "../../db/client.js";
import { getLearningPathBySlug, listPublishedLearningPaths } from "../../engine/learningPaths.js";
import { ConflictError } from "../../lib/errors.js";
import { handler, pathParam, requireUser } from "../middleware.js";
import { localeFromRequest } from "../../translation/locale.js";

export const learningPathsRouter = Router();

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
