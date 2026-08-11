import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const locale = z.enum(["es", "en"]).default("es");
const id = z.string().min(1).max(120);

export interface XpansiveMcpOptions {
  apiBaseUrl: string;
  authorization?: string;
}

export function createXpansiveMcpServer(options: XpansiveMcpOptions): McpServer {
  const server = new McpServer(
    { name: "xpansive", version: "1.0.0" },
    { instructions: "Xpansive is a structured knowledge graph. Spaces contain areas; concepts are nodes; explicit relations are semantic or technical edges; routes are ordered pedagogical sequences. Never infer a technical relation from route adjacency. Public tools need no authentication. Collaboration tools require a personal Xpansive bearer token." },
  );

  const api = async (path: string, init?: RequestInit): Promise<unknown> => {
    const headers = new Headers(init?.headers);
    headers.set("Accept", "application/json");
    if (init?.body !== undefined) headers.set("Content-Type", "application/json");
    if (options.authorization !== undefined) headers.set("Authorization", options.authorization);
    const response = await fetch(`${options.apiBaseUrl}${path}`, { ...init, headers });
    const body: unknown = await response.json().catch(() => ({ error: { code: "invalid_response", message: "Xpansive returned a non-JSON response." } }));
    if (!response.ok) throw new Error(JSON.stringify(body));
    return body;
  };

  const result = async (work: () => Promise<unknown>) => {
    try {
      return { content: [{ type: "text" as const, text: JSON.stringify(await work()) }] };
    } catch (error) {
      return { isError: true, content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Unknown error" }] };
    }
  };

  server.registerTool("xpansive.search", { description: "Search public concepts, routes, areas and spaces. Results declare their entity type and content locale.", inputSchema: { q: z.string().min(2).max(200), locale, limit: z.number().int().min(1).max(50).optional() }, annotations: { readOnlyHint: true } }, ({ q, locale: lang, limit }) => result(() => api(`/v1/agent/search?q=${encodeURIComponent(q)}&locale=${lang}${limit === undefined ? "" : `&limit=${limit}`}`)));
  server.registerTool("xpansive.get_space", { description: "Get a knowledge space and its areas by stable code.", inputSchema: { code: id }, annotations: { readOnlyHint: true } }, ({ code }) => result(() => api(`/v1/agent/spaces/${encodeURIComponent(code)}`)));
  server.registerTool("xpansive.get_area", { description: "Get an area and its published learning routes.", inputSchema: { code: id, locale }, annotations: { readOnlyHint: true } }, ({ code, locale: lang }) => result(() => api(`/v1/agent/areas/${encodeURIComponent(code)}?locale=${lang}`)));
  server.registerTool("xpansive.get_concept", { description: "Get a published concept identified by UUID or stable slug.", inputSchema: { id, locale }, annotations: { readOnlyHint: true } }, ({ id: conceptId, locale: lang }) => result(() => api(`/v1/agent/concepts/${encodeURIComponent(conceptId)}?locale=${lang}`)));
  server.registerTool("xpansive.get_concept_context", { description: "Get one concept with explicit relations, derived dependencies, route positions and pedagogical adjacency. Route adjacency is never a technical relation.", inputSchema: { id, locale }, annotations: { readOnlyHint: true } }, ({ id: conceptId, locale: lang }) => result(() => api(`/v1/agent/concepts/${encodeURIComponent(conceptId)}/context?locale=${lang}`)));
  server.registerTool("xpansive.get_route", { description: "Get a published ordered pedagogical route by stable slug.", inputSchema: { slug: id, locale }, annotations: { readOnlyHint: true } }, ({ slug, locale: lang }) => result(() => api(`/v1/agent/routes/${encodeURIComponent(slug)}?locale=${lang}`)));
  server.registerTool("xpansive.explore_graph", { description: "Explore a bounded public subgraph around concept UUIDs or slugs.", inputSchema: { conceptIds: z.array(id).min(1).max(20), depth: z.number().int().min(0).max(4).default(1), relationTypes: z.array(z.string().min(1).max(60)).max(30).optional(), locale }, annotations: { readOnlyHint: true } }, ({ locale: lang, ...body }) => result(() => api(`/v1/agent/graph/explore?locale=${lang}`, { method: "POST", body: JSON.stringify(body) })));
  server.registerTool("xpansive.find_learning_path", { description: "Deterministically select an applicable published route using explicit outcomes, prerequisites, goals and editorial priority.", inputSchema: { targetConceptId: id, knownConceptIds: z.array(id).max(500).default([]), goal: z.string().min(1).max(120).optional(), locale }, annotations: { readOnlyHint: true } }, ({ locale: lang, ...body }) => result(() => api(`/v1/agent/learning-path?locale=${lang}`, { method: "POST", body: JSON.stringify(body) })));
  server.registerTool("xpansive.create_proposal", { description: "Create a proposal through Xpansive's authenticated workflow. Requires Authorization: Bearer xp_pat_... and never writes graph tables directly.", inputSchema: { kind: z.string().min(1).max(80), payload: z.record(z.string(), z.unknown()), targetSlug: id.optional(), targetPathSlug: id.optional(), targetRelationId: z.string().uuid().optional(), target: z.object({ sourceSlug: id, relationType: id, targetSlug: id }).optional() }, annotations: { readOnlyHint: false, destructiveHint: false } }, (input) => result(async () => {
    if (options.authorization === undefined) throw new Error("Authorization: Bearer xp_pat_... is required for collaboration tools.");
    return api("/proposals", { method: "POST", body: JSON.stringify(input) });
  }));

  return server;
}
