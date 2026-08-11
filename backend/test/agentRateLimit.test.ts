import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { agentRateLimit } from "../src/api/agentRateLimit.js";
import { errorHandler } from "../src/api/middleware.js";

const servers: Array<{ close: () => void }> = [];
afterEach(() => { for (const server of servers.splice(0)) server.close(); });

describe("límite público de agentes", () => {
  it("devuelve un 429 estructurado y Retry-After sin challenge HTML", async () => {
    const app = express();
    app.use(agentRateLimit({ windowMs: 60_000, maxRequests: 1 }));
    app.get("/", (_req, res) => { res.json({ ok: true }); });
    app.use(errorHandler);
    const server = app.listen(0);
    servers.push(server);
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("Puerto no disponible");
    const url = `http://127.0.0.1:${address.port}/`;

    expect((await fetch(url)).status).toBe(200);
    const limited = await fetch(url);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("content-type")).toContain("application/json");
    expect(limited.headers.get("retry-after")).toBe("60");
    expect(await limited.json()).toMatchObject({ error: { code: "too_many_requests" } });
  });
});
