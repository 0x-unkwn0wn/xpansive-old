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
import { agentRouter } from "./routes/agent.js";
import { apiTokensRouter } from "./routes/apiTokens.js";
import { agentRateLimit } from "./agentRateLimit.js";
import { mcpRouter } from "./routes/mcp.js";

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
  app.use((req, res, next) => {
    const publicMachineRoute = req.path === "/" || req.path === "/llms.txt" ||
      req.path === "/api" || req.path === "/api/" || req.path === "/api/openapi.json" ||
      req.path === "/api/v1/agent" || req.path.startsWith("/api/v1/agent/");
    res.header("Access-Control-Allow-Origin", publicMachineRoute ? "*" : config.frontendOrigin);
    if (!publicMachineRoute) res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
    res.header("Vary", "Origin");
    next();
  });
  app.options(/.*/, (_req, res) => {
    res.sendStatus(204);
  });

  app.use(resolveCurrentUser);

  app.use("/mcp", mcpRouter);

  const api = express.Router();
  api.get("/openapi.json", (req, res) => {
    // El documento admin (`/users`, `/admin/*`, altas de catalogo) solo se
    // sirve con sesion de admin. No es control de acceso -cada ruta lo exige
    // por su cuenta con `assertIsAdmin`, sesion o no- sino evitar publicar sin
    // necesidad la forma exacta de esa superficie a quien no puede usarla. Por
    // eso la respuesta depende del llamante y no se cachea en un proxy publico
    // compartido entre sesiones distintas.
    const includeAdmin = req.currentUser?.role === "admin";
    res.setHeader("Cache-Control", includeAdmin ? "private, no-store" : "public, max-age=300, s-maxage=3600");
    res.json(buildOpenApiDocument({ includeAdmin }));
  });
  api.use(authRouter);
  api.use(apiTokensRouter);
  api.get("/", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
    res.json({ name: "Xpansive API", version: "v1", openapi: "/api/openapi.json", llms: "/llms.txt", agentApi: "/api/v1/agent", mcp: "/mcp" });
  });
  api.use("/v1/agent", agentRateLimit(config.agentRateLimit), agentRouter);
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
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
    res.json({
      name: "Xpansive API",
      docs: "/api/openapi.json",
      health: "/api/health",
      mcp: "/mcp",
    });
  });

  app.get("/llms.txt", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
    res.type("text/plain").send([
      "# Xpansive", "", "Xpansive is a structured, multilingual knowledge graph.",
      "Spaces organize broad knowledge domains. Areas organize learning routes within spaces.",
      "Concepts are global knowledge nodes. Relations are explicit semantic or technical edges.",
      "Routes are ordered pedagogical sequences. Route adjacency does not imply a technical relation.", "",
      "Prefer the structured API over scraping the frontend.", "OpenAPI: /api/openapi.json", "Agent REST API: /api/v1/agent", "Remote MCP (Streamable HTTP): /mcp", "Local MCP: xpansive-mcp stdio server in this repository.",
    ].join("\n"));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
