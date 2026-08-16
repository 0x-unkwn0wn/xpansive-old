import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { log } from "../lib/logger.js";

const locale = z.enum(["es", "en"]).default("es");
const language = z.enum(["es", "en"]).default("es").describe("Language for localized titles and summaries.");
const id = z.string().min(1).max(120);

export interface XpansiveMcpOptions {
  apiBaseUrl: string;
  authorization?: string;
}

function toolNameForPath(path: string): string {
  const clean = path.split("?")[0]!;
  if (clean.includes("learning-plan")) return "xpansive.get_learning_plan";
  if (clean.includes("compare-concepts")) return "xpansive.compare_concepts";
  if (clean.endsWith("/analysis")) return "xpansive.analyze_route";
  if (clean.endsWith("/overview")) return "xpansive.get_area_overview";
  if (clean.endsWith("/learning-context")) return "xpansive.get_concept_learning_context";
  if (clean.includes("resolve-concepts")) return "xpansive.resolve_concepts";
  if (clean.includes("/concepts/batch")) return "xpansive.get_concepts";
  if (clean.includes("graph/explore")) return "xpansive.explore_graph";
  if (clean.includes("learning-path")) return "xpansive.find_learning_path";
  if (clean.includes("search")) return "xpansive.search";
  if (clean.includes("/routes/")) return "xpansive.get_route";
  if (clean.includes("/concepts/")) return clean.endsWith("/context") ? "xpansive.get_concept_context" : "xpansive.get_concept";
  if (clean.includes("/areas/")) return "xpansive.get_area";
  return "xpansive.other";
}

function compositePath(path: string): boolean {
  return ["learning-plan", "compare-concepts", "/analysis", "/overview", "learning-context"].some((part) => path.includes(part));
}

export function createXpansiveMcpServer(options: XpansiveMcpOptions): McpServer {
  const server = new McpServer(
    { name: "xpansive", version: "1.0.0" },
    { instructions: "Xpansive is a structured knowledge graph. Prefer the highest-level tool that can answer the user's request. Avoid repeated primitive calls when a composite tool can return the same information in one operation. Use primitive tools primarily for follow-up exploration or when no composite tool matches. Do not fetch every concept individually if a previous tool result already contains the required summaries and relationships. Explicit relations are facts; route order and graph metrics are labeled derived or pedagogical evidence. Never infer a technical relation from route adjacency. Public tools need no authentication. Collaboration tools require a personal Xpansive bearer token." },
  );

  const api = async (path: string, init?: RequestInit): Promise<unknown> => {
    const started = process.hrtime.bigint();
    const headers = new Headers(init?.headers);
    headers.set("Accept", "application/json");
    if (init?.body !== undefined) headers.set("Content-Type", "application/json");
    if (options.authorization !== undefined) headers.set("Authorization", options.authorization);
    const response = await fetch(`${options.apiBaseUrl}${path}`, { ...init, headers });
    const body: unknown = await response.json().catch(() => ({ error: { code: "invalid_response", message: "Xpansive returned a non-JSON response." } }));
    const resultCount = body !== null && typeof body === "object" ? Object.values(body).find((value) => Array.isArray(value)) as unknown[] | undefined : undefined;
    const bodyRecord = body !== null && typeof body === "object" ? body as Record<string, unknown> : undefined;
    log("info", { event: "mcp_tool", toolName: toolNameForPath(path), level: compositePath(path) ? "composite" : "primitive", durationMs: Math.round(Number(process.hrtime.bigint() - started) / 10_000) / 100, resultCount: resultCount?.length ?? (body === null ? 0 : 1), responseBytes: Buffer.byteLength(JSON.stringify(body)), embeddedConceptCount: Array.isArray(bodyRecord?.["concepts"]) ? bodyRecord["concepts"].length : undefined, embeddedRelationCount: Array.isArray(bodyRecord?.["relationships"]) ? bodyRecord["relationships"].length : Array.isArray(bodyRecord?.["mainRelations"]) ? bodyRecord["mainRelations"].length : undefined, truncated: bodyRecord?.["truncated"] === true, cacheHit: (bodyRecord?.["cache"] as Record<string, unknown> | undefined)?.["hit"] ?? (bodyRecord?.["cache"] as Record<string, unknown> | undefined)?.["catalogHit"], authenticated: options.authorization !== undefined, status: response.ok ? "ok" : "error", httpStatus: response.status });
    if (!response.ok) throw new Error(JSON.stringify(body));
    return body;
  };

  const result = async (work: () => Promise<unknown>) => {
    try {
      const value = await work();
      return { content: [{ type: "text" as const, text: JSON.stringify(value) }], ...(value !== null && typeof value === "object" && !Array.isArray(value) ? { structuredContent: value as Record<string, unknown> } : {}) };
    } catch (error) {
      return { isError: true, content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Unknown error" }] };
    }
  };

  server.registerTool("xpansive.search", { description: "Primitive discovery tool. Search public concepts, routes, areas and spaces when the intended entity is unknown. For learning plans, comparisons, route analysis, or area overviews prefer the matching composite tool.", inputSchema: { q: z.string().min(2).max(200), locale, limit: z.number().int().min(1).max(50).optional() }, annotations: { readOnlyHint: true } }, ({ q, locale: lang, limit }) => result(() => api(`/v1/agent/search?q=${encodeURIComponent(q)}&locale=${lang}${limit === undefined ? "" : `&limit=${limit}`}`)));
  server.registerTool("xpansive.get_space", { description: "Discover a knowledge space by stable code, including its areas and complete active relation ontology. Cache this schema and reuse it before querying concepts or routes.", inputSchema: { code: id }, annotations: { readOnlyHint: true } }, ({ code }) => result(() => api(`/v1/agent/spaces/${encodeURIComponent(code)}`)));
  server.registerTool("xpansive.get_area", { description: "Get an area and its published learning routes.", inputSchema: { code: id, locale }, annotations: { readOnlyHint: true } }, ({ code, locale: lang }) => result(() => api(`/v1/agent/areas/${encodeURIComponent(code)}?locale=${lang}`)));
  server.registerTool("xpansive.get_concept", { description: "Primitive detail tool. Get one published concept by UUID or stable slug. Reuse embedded concept summaries from composite results instead of calling this repeatedly.", inputSchema: { id, locale }, annotations: { readOnlyHint: true } }, ({ id: conceptId, locale: lang }) => result(() => api(`/v1/agent/concepts/${encodeURIComponent(conceptId)}?locale=${lang}`)));
  server.registerTool("xpansive.get_concept_context", { description: "Primitive compatibility tool for one concept's explicit relations and route adjacency. Prefer get_concept_learning_context when the user asks what comes before/after, dependencies, routes, role, or learning position.", inputSchema: { id, locale }, annotations: { readOnlyHint: true } }, ({ id: conceptId, locale: lang }) => result(() => api(`/v1/agent/concepts/${encodeURIComponent(conceptId)}/context?locale=${lang}`)));
  server.registerTool("xpansive.get_route", { description: "Primitive route detail tool. Get the ordered editorial route. Prefer analyze_route for questions about prerequisites, sequence, structural jumps, or the whole route.", inputSchema: { slug: id, locale }, annotations: { readOnlyHint: true } }, ({ slug, locale: lang }) => result(() => api(`/v1/agent/routes/${encodeURIComponent(slug)}?locale=${lang}`)));
  server.registerTool("xpansive.explore_graph", { description: "Explore one bounded subgraph in a single call when the user names several concepts and asks how they relate. Use composite intent tools for learning plans, comparisons, routes, and areas.", inputSchema: { conceptIds: z.array(id).min(1).max(20), depth: z.number().int().min(0).max(4).default(1), relationTypes: z.array(z.string().min(1).max(60)).max(30).optional(), locale }, annotations: { readOnlyHint: true } }, ({ locale: lang, ...body }) => result(() => api(`/v1/agent/graph/explore?locale=${lang}`, { method: "POST", body: JSON.stringify(body) })));
  server.registerTool("xpansive.find_learning_path", { description: "Compatibility tool that selects a route from already-resolved IDs. Prefer get_learning_plan when the user states a target and prior knowledge; it resolves terms and returns missing concepts, order, routes, and evidence in one call.", inputSchema: { targetConceptId: id, knownConceptIds: z.array(id).max(500).default([]), goal: z.string().min(1).max(120).optional(), locale }, annotations: { readOnlyHint: true } }, ({ locale: lang, ...body }) => result(() => api(`/v1/agent/learning-path?locale=${lang}`, { method: "POST", body: JSON.stringify(body) })));
  server.registerTool("xpansive.resolve_concepts", { description: "Resolve up to 50 human terms together using stable IDs, slugs, localized titles, and editorial aliases. Returns resolved, ambiguous candidates, and unresolved terms without AI inference. Use instead of repeated search calls.", inputSchema: { terms: z.array(id).min(1).max(50), language }, annotations: { readOnlyHint: true } }, ({ terms, language: lang }) => result(() => api(`/v1/agent/resolve-concepts?locale=${lang}`, { method: "POST", body: JSON.stringify({ terms }) })));
  server.registerTool("xpansive.get_concepts", { description: "Batch primitive: fetch compact self-contained records for up to 50 concept IDs, slugs, titles, or aliases in one call. Prefer embedded records already returned by composite tools.", inputSchema: { ids: z.array(id).min(1).max(50), language }, annotations: { readOnlyHint: true } }, ({ ids, language: lang }) => result(() => api(`/v1/agent/concepts/batch?locale=${lang}`, { method: "POST", body: JSON.stringify({ ids }) })));
  server.registerTool("xpansive.get_learning_plan", { description: "Use when the user wants to learn a target concept and mentions concepts they already know. Resolves all terms, prerequisites, technical dependencies, route order, missing concepts, recommended order, relevant routes, and evidence in one call. Prefer this over search, get_concept, get_concept_context, get_route, or explore_graph calls.", inputSchema: { target: id, known: z.array(id).max(50).default([]), goal: z.string().min(1).max(120).optional(), language }, annotations: { readOnlyHint: true } }, ({ language: lang, ...body }) => result(() => api(`/v1/agent/learning-plan?locale=${lang}`, { method: "POST", body: JSON.stringify(body) })));
  server.registerTool("xpansive.compare_concepts", { description: "Use when the user asks to compare two or more concepts. Returns resolved concepts, direct and shared graph relationships, dependencies, structural differences, common routes, pedagogical positions, and explicit alternatives/equivalences in one call. Do not make multiple get_concept calls unless deeper details are requested.", inputSchema: { concepts: z.array(id).min(2).max(10), language }, annotations: { readOnlyHint: true } }, ({ concepts, language: lang }) => result(() => api(`/v1/agent/compare-concepts?locale=${lang}`, { method: "POST", body: JSON.stringify({ concepts }) })));
  server.registerTool("xpansive.analyze_route", { description: "Prefer when the user asks about the structure, prerequisites, sequence, gaps, or quality signals of an entire learning route. Returns ordered concepts, consecutive-step relations, shared concepts, structural roles, and deterministic discontinuity evidence in one call.", inputSchema: { route: id, language }, annotations: { readOnlyHint: true } }, ({ route, language: lang }) => result(() => api(`/v1/agent/routes/${encodeURIComponent(route)}/analysis?locale=${lang}`)));
  server.registerTool("xpansive.get_area_overview", { description: "Use when the user asks what a knowledge area covers, how it is organized, or what to learn first. Returns routes, compact concepts, foundations, hubs, connectors, specialized concepts, graph statistics, and a bounded subgraph in one call.", inputSchema: { area: id, language }, annotations: { readOnlyHint: true } }, ({ area, language: lang }) => result(() => api(`/v1/agent/areas/${encodeURIComponent(area)}/overview?locale=${lang}`)));
  server.registerTool("xpansive.get_concept_learning_context", { description: "Use for a comprehensive learning view of one known concept: summary, relations, prerequisites, dependencies, dependents, previous/next concepts, routes and positions, foundation distance, structural role, alternatives, and important neighbors in one call.", inputSchema: { id, language }, annotations: { readOnlyHint: true } }, ({ id: conceptId, language: lang }) => result(() => api(`/v1/agent/concepts/${encodeURIComponent(conceptId)}/learning-context?locale=${lang}`)));
  server.registerTool("xpansive.create_proposal", { description: "Create a proposal through Xpansive's authenticated workflow. Requires Authorization: Bearer xp_pat_... and never writes graph tables directly.", inputSchema: { kind: z.string().min(1).max(80), payload: z.record(z.string(), z.unknown()), targetSlug: id.optional(), targetPathSlug: id.optional(), targetRelationId: z.string().uuid().optional(), target: z.object({ sourceSlug: id, relationType: id, targetSlug: id }).optional() }, annotations: { readOnlyHint: false, destructiveHint: false } }, (input) => result(async () => {
    if (options.authorization === undefined) throw new Error("Authorization: Bearer xp_pat_... is required for collaboration tools.");
    return api("/proposals", { method: "POST", body: JSON.stringify(input) });
  }));

  return server;
}
