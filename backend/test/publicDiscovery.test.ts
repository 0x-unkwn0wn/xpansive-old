import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";

const servers: Array<{ close: () => void }> = [];
afterEach(() => { for (const server of servers.splice(0)) server.close(); });

async function request(path: string, origin?: string): Promise<Response> {
  const server = createApp().listen(0);
  servers.push(server);
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Puerto no disponible");
  return fetch(`http://127.0.0.1:${address.port}${path}`, origin ? { headers: { Origin: origin } } : undefined);
}

describe("descubrimiento público", () => {
  it("publica llms.txt como texto y no como HTML de la SPA", async () => {
    const response = await request("/llms.txt");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toContain("Agent REST API: /api/v1/agent");
  });

  it("publica los índices y OpenAPI como JSON", async () => {
    for (const path of ["/", "/api", "/api/", "/api/v1/agent", "/api/openapi.json"]) {
      const response = await request(path);
      expect(response.status, path).toBe(200);
      expect(response.headers.get("content-type"), path).toContain("application/json");
    }
  });

  it("permite CORS público sin habilitar credenciales", async () => {
    const response = await request("/api/v1/agent", "https://client.example");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.has("access-control-allow-credentials")).toBe(false);
  });

  it("mantiene CORS restringido en rutas de sesión", async () => {
    const response = await request("/api/auth/me", "https://client.example");
    expect(response.headers.get("access-control-allow-origin")).not.toBe("*");
    expect(response.headers.get("access-control-allow-credentials")).toBe("true");
  });
});
