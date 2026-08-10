import express from "express";
import { buildOpenApiDocument } from "./openapi.js";
import {
  errorHandler,
  notFoundHandler,
  resolveCurrentUser,
} from "./middleware.js";
import { config } from "../config.js";
import { authRouter } from "./routes/auth.js";
import { catalogRouter } from "./routes/catalog.js";
import { conceptsRouter } from "./routes/concepts.js";
import { graphAnalysisRouter } from "./routes/graphAnalysis.js";
import { learningPathsRouter } from "./routes/learningPaths.js";
import { proposalsRouter } from "./routes/proposals.js";
import { relationsRouter } from "./routes/relations.js";
import { systemRouter } from "./routes/system.js";
import { LoginRateLimiter } from "./loginRateLimit.js";
import { observeRequest } from "./observability.js";
import { discoveryRouter } from "./routes/discovery.js";

export function createApp(): express.Express {
  const app = express();

  if (config.trustProxyHops > 0) app.set("trust proxy", config.trustProxyHops);
  app.locals.loginRateLimiter = new LoginRateLimiter(config.loginRateLimit);

  app.use(observeRequest);

  app.use(express.json({ limit: "1mb" }));

  /**
   * CORS con credenciales. Ya no vale el comodin `*`: en cuanto la identidad
   * viaja en una cookie, el navegador exige un origen concreto y
   * `Allow-Credentials`. En desarrollo esto casi no se usa, porque el proxy de
   * Vite hace que el frontend pida al mismo origen.
   *
   * `Vary: Origin` porque la respuesta depende de quien pregunte: sin el, una
   * cache podria servirle a un origen la cabecera calculada para otro.
   */
  app.use((_req, res, next) => {
    res.header("Access-Control-Allow-Origin", config.frontendOrigin);
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Headers", "Content-Type");
    res.header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, OPTIONS");
    res.header("Vary", "Origin");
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
  api.use(authRouter);
  api.use(catalogRouter);
  api.use(conceptsRouter);
  api.use(relationsRouter);
  api.use(graphAnalysisRouter);
  api.use(discoveryRouter);
  api.use(learningPathsRouter);
  api.use(proposalsRouter);
  api.use(systemRouter);

  app.use("/api", api);

  app.get("/", (_req, res) => {
    res.json({
      name: "Xpansive API",
      docs: "/api/openapi.json",
      health: "/api/health",
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
