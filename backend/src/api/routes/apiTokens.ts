import { Router } from "express";
import { db } from "../../db/client.js";
import { createPersonalApiToken, listPersonalApiTokens, revokePersonalApiToken } from "../../engine/apiTokens.js";
import { BadRequestError, NotFoundError } from "../../lib/errors.js";
import { asObject, optionalString, rejectUnknownKeys, requireString, requireUuid } from "../../lib/parse.js";
import { handler, pathParam, requireUser } from "../middleware.js";

export const apiTokensRouter = Router();
apiTokensRouter.get("/auth/api-tokens", handler(async (req, res) => { const user = requireUser(req); res.setHeader("Cache-Control", "no-store"); res.json({ items: await listPersonalApiTokens(db, user.id) }); }));
apiTokensRouter.post("/auth/api-tokens", handler(async (req, res) => {
  const user = requireUser(req); const body = asObject(req.body, "body"); rejectUnknownKeys(body, ["name", "expiresAt"], "body");
  const rawExpiry = optionalString(body, "expiresAt", { max: 40 }); const expiry = rawExpiry === undefined ? undefined : new Date(rawExpiry);
  if (expiry !== undefined && (Number.isNaN(expiry.getTime()) || expiry <= new Date())) throw new BadRequestError('"expiresAt" debe ser una fecha futura.');
  res.setHeader("Cache-Control", "no-store"); res.status(201).json(await createPersonalApiToken(db, user.id, requireString(body, "name", { max: 120 }), expiry));
}));
apiTokensRouter.delete("/auth/api-tokens/:id", handler(async (req, res) => { const user = requireUser(req); if (!await revokePersonalApiToken(db, user.id, requireUuid(pathParam(req, "id"), "id"))) throw new NotFoundError("El token no existe o ya esta revocado."); res.status(204).end(); }));
