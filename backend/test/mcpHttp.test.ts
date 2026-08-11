import { request, type Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";

let server: Server;
let baseUrl: string;

beforeEach(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Puerto MCP no disponible");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error === undefined ? resolve() : reject(error)));
});

describe("MCP remoto Streamable HTTP", () => {
  it("negocia el protocolo oficial y publica las tools sin sesión", async () => {
    const client = new Client({ name: "xpansive-test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`)));
    const listed = await client.listTools();
    expect(listed.tools.map((tool) => tool.name)).toEqual(expect.arrayContaining([
      "xpansive.search",
      "xpansive.get_concept_context",
      "xpansive.find_learning_path",
      "xpansive.get_learning_plan",
      "xpansive.resolve_concepts",
      "xpansive.get_concepts",
      "xpansive.compare_concepts",
      "xpansive.analyze_route",
      "xpansive.get_area_overview",
      "xpansive.get_concept_learning_context",
      "xpansive.create_proposal",
    ]));
    const learningPlan = listed.tools.find((tool) => tool.name === "xpansive.get_learning_plan");
    expect(learningPlan?.description).toContain("Prefer this over search");
    expect(learningPlan?.inputSchema).toMatchObject({ properties: { target: {}, known: {}, language: {} }, required: ["target"] });
    expect(listed.tools.find((tool) => tool.name === "xpansive.compare_concepts")?.description).toContain("one call");

    const protectedCall = await client.callTool({ name: "xpansive.create_proposal", arguments: { kind: "create_concept", payload: {} } });
    expect(protectedCall.isError).toBe(true);
    expect(JSON.stringify(protectedCall.content)).toContain("Authorization");
    await client.close();
  });

  it("rechaza Origin y Host ajenos y métodos no soportados", async () => {
    const badOrigin = await fetch(`${baseUrl}/mcp`, { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
    expect(badOrigin.status).toBe(403);
    const badHostStatus = await new Promise<number>((resolve, reject) => {
      const outgoing = request(`${baseUrl}/mcp`, { method: "POST", headers: { Host: "evil.example", "Content-Type": "application/json" } }, (incoming) => {
        incoming.resume();
        resolve(incoming.statusCode ?? 0);
      });
      outgoing.on("error", reject);
      outgoing.end("{}");
    });
    expect(badHostStatus).toBe(421);
    const get = await fetch(`${baseUrl}/mcp`);
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toBe("POST, OPTIONS");
  });
});
