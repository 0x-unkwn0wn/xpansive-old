import express from "express";
import { buildOpenApiDocument } from "./openapi.js";
import {
  errorHandler,
  notFoundHandler,
  resolveCurrentUser,
} from "./middleware.js";
import { catalogRouter } from "./routes/catalog.js";
import { conceptsRouter } from "./routes/concepts.js";
import { proposalsRouter } from "./routes/proposals.js";
import { relationsRouter } from "./routes/relations.js";

export function createApp(): express.Express {
  const app = express();

  app.use(express.json({ limit: "1mb" }));

  // El frontend de Vite corre en otro puerto en desarrollo. Se abre a cualquier
  // origen porque la API no lleva cookies ni credenciales reales: la identidad va
  // en X-User-Id y esto no debe salir de local.
  app.use((_req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Content-Type, X-User-Id");
    res.header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    next();
  });
  app.options(/.*/, (_req, res) => {
    res.sendStatus(204);
  });

  app.use(resolveCurrentUser);

  const api = express.Router();
  api.get("/openapi.json", (_req, res) => {
    res.json(buildOpenApiDocument());
  });
  api.use(catalogRouter);
  api.use(conceptsRouter);
  api.use(relationsRouter);
  api.use(proposalsRouter);

  app.use("/api", api);

  app.get("/", (_req, res) => {
    res.json({
      name: "Phoenix-Knowledge API",
      docs: "/api/openapi.json",
      health: "/api/health",
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
