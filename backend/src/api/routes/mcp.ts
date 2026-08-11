import { Router } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { config } from "../../config.js";
import { createXpansiveMcpServer } from "../../mcp/xpansiveServer.js";
import { agentRateLimit } from "../agentRateLimit.js";

export const mcpRouter = Router();

mcpRouter.use((req, res, next) => {
  if (!config.mcp.allowedHosts.includes(req.hostname.toLowerCase())) {
    res.status(421).json({ error: { code: "misdirected_request", message: "Host no permitido para MCP." } });
    return;
  }
  const origin = req.get("Origin");
  if (origin !== undefined && !config.mcp.allowedOrigins.includes(origin)) {
    res.status(403).json({ error: { code: "forbidden_origin", message: "Origin no permitido para MCP." } });
    return;
  }
  next();
});

mcpRouter.use(agentRateLimit(config.agentRateLimit));

mcpRouter.post("/", async (req, res) => {
  const authorization = req.get("Authorization");
  const server = createXpansiveMcpServer({
    apiBaseUrl: config.mcp.apiBaseUrl,
    ...(authorization === undefined ? {} : { authorization }),
  });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { void transport.close(); void server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
  }
});

mcpRouter.all("/", (_req, res) => {
  res.setHeader("Allow", "POST, OPTIONS");
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
});
