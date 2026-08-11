import { stdin, stdout } from "node:process";

const baseUrl = (process.env["XPANSIVE_API_URL"] ?? "http://localhost:3000/api").replace(/\/$/, "");
const token = process.env["XPANSIVE_API_TOKEN"];

const tools = [
  tool("xpansive.search", "Search public concepts, routes, areas and spaces. Results declare their entity type and content locale.", { q: string(), locale: locale(), limit: integer(1, 50) }, ["q"]),
  tool("xpansive.get_space", "Get a knowledge space and its areas by stable code.", { code: string() }, ["code"]),
  tool("xpansive.get_area", "Get an area and its published learning routes.", { code: string(), locale: locale() }, ["code"]),
  tool("xpansive.get_concept", "Get the published concept identified by its stable slug.", { id: string(), locale: locale() }, ["id"]),
  tool("xpansive.get_concept_context", "Get one concept with explicit relations, semantically derived dependencies, route positions and pedagogical adjacency. Route adjacency is never a technical relation.", { id: string(), locale: locale() }, ["id"]),
  tool("xpansive.get_route", "Get a published ordered pedagogical route by stable slug.", { slug: string(), locale: locale() }, ["slug"]),
  tool("xpansive.explore_graph", "Explore a bounded public subgraph around concept UUIDs or slugs. relationTypes must be explicit relation type codes.", { conceptIds: array(string(), 1, 20), depth: integer(0, 4), relationTypes: array(string(), 0, 30), locale: locale() }, ["conceptIds"]),
  tool("xpansive.find_learning_path", "Deterministically select an applicable published route whose structured outcomes cover the target. Uses explicit prerequisites, goals, editorial priority, duration and difficulty; it never invents equivalence or calls an LLM.", { targetConceptId: string(), knownConceptIds: array(string(), 0, 500), goal: string(), locale: locale() }, ["targetConceptId", "knownConceptIds"]),
  tool("xpansive.create_proposal", "Create a proposal through Xpansive's normal authenticated workflow. This never writes graph tables directly and requires XPANSIVE_API_TOKEN.", { kind: string(), payload: { type: "object", additionalProperties: true }, targetSlug: string(), targetPathSlug: string(), targetRelationId: string(), target: { type: "object", additionalProperties: false, properties: { sourceSlug: string(), relationType: string(), targetSlug: string() } } }, ["kind", "payload"]),
] as const;

function string() { return { type: "string" } as const; }
function locale() { return { type: "string", enum: ["es", "en"], default: "es" } as const; }
function integer(minimum: number, maximum: number) { return { type: "integer", minimum, maximum } as const; }
function array(items: unknown, minItems: number, maxItems: number) { return { type: "array", items, minItems, maxItems } as const; }
function tool(name: string, description: string, properties: Record<string, unknown>, required: string[]) { return { name, description, inputSchema: { type: "object", additionalProperties: false, properties, required } }; }

async function api(path: string, init?: RequestInit): Promise<unknown> {
  const headers = new Headers(init?.headers); headers.set("Accept", "application/json");
  if (init?.body !== undefined) headers.set("Content-Type", "application/json");
  if (token !== undefined) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const body: unknown = await response.json().catch(() => ({ error: { code: "invalid_response", message: "Xpansive returned a non-JSON response." } }));
  if (!response.ok) throw new Error(JSON.stringify(body)); return body;
}

async function call(name: string, a: Record<string, unknown>): Promise<unknown> {
  const lang = a["locale"] === "en" ? "en" : "es"; const query = `?locale=${lang}`;
  switch (name) {
    case "xpansive.search": return api(`/v1/agent/search?q=${encodeURIComponent(String(a["q"]))}&locale=${lang}${a["limit"] ? `&limit=${a["limit"]}` : ""}`);
    case "xpansive.get_space": return api(`/v1/agent/spaces/${encodeURIComponent(String(a["code"]))}`);
    case "xpansive.get_area": return api(`/v1/agent/areas/${encodeURIComponent(String(a["code"]))}${query}`);
    case "xpansive.get_concept": return api(`/v1/agent/concepts/${encodeURIComponent(String(a["id"]))}${query}`);
    case "xpansive.get_concept_context": return api(`/v1/agent/concepts/${encodeURIComponent(String(a["id"]))}/context${query}`);
    case "xpansive.get_route": return api(`/v1/agent/routes/${encodeURIComponent(String(a["slug"]))}${query}`);
    case "xpansive.explore_graph": { const { locale: _, ...body } = a; return api(`/v1/agent/graph/explore${query}`, { method: "POST", body: JSON.stringify(body) }); }
    case "xpansive.find_learning_path": { const { locale: _, ...body } = a; return api(`/v1/agent/learning-path${query}`, { method: "POST", body: JSON.stringify(body) }); }
    case "xpansive.create_proposal": { if (!token) throw new Error("XPANSIVE_API_TOKEN is required."); return api("/proposals", { method: "POST", body: JSON.stringify(a) }); }
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

let buffer = Buffer.alloc(0);
stdin.on("data", (chunk: Buffer) => { buffer = Buffer.concat([buffer, chunk]); void drain(); });
async function drain() {
  while (true) {
    const end = buffer.indexOf("\r\n\r\n"); if (end < 0) return;
    const header = buffer.subarray(0, end).toString(); const match = /Content-Length:\s*(\d+)/i.exec(header); if (!match) { buffer = buffer.subarray(end + 4); continue; }
    const length = Number(match[1]); if (buffer.length < end + 4 + length) return;
    const raw = buffer.subarray(end + 4, end + 4 + length).toString(); buffer = buffer.subarray(end + 4 + length);
    const request = JSON.parse(raw) as { id?: unknown; method: string; params?: Record<string, unknown> };
    if (request.id === undefined) continue;
    try {
      let result: unknown;
      if (request.method === "initialize") result = { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "xpansive", version: "0.1.0" }, instructions: "Xpansive is a structured knowledge graph. Spaces contain areas; concepts are nodes; explicit relations are semantic or technical edges; routes are ordered pedagogical sequences. Never infer a technical relation from route adjacency." };
      else if (request.method === "tools/list") result = { tools };
      else if (request.method === "tools/call") { const p = request.params ?? {}; const value = await call(String(p["name"]), (p["arguments"] ?? {}) as Record<string, unknown>); result = { content: [{ type: "text", text: JSON.stringify(value) }] }; }
      else throw new Error(`Method not found: ${request.method}`);
      send({ jsonrpc: "2.0", id: request.id, result });
    } catch (error) { send({ jsonrpc: "2.0", id: request.id, error: { code: -32000, message: error instanceof Error ? error.message : "Unknown error" } }); }
  }
}
function send(value: unknown) { const body = Buffer.from(JSON.stringify(value)); stdout.write(`Content-Length: ${body.length}\r\n\r\n`); stdout.write(body); }
