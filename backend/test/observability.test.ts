import type { AddressInfo } from "node:net";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { observeRequest } from "../src/api/observability.js";

afterEach(() => vi.restoreAllMocks());

describe("observabilidad HTTP", () => {
  it("propaga un request id valido y registra el resumen sin datos sensibles", async () => {
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const app = express();
    app.use(observeRequest);
    app.get("/prueba", (_req, res) => res.json({ ok: true }));
    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));

    try {
      const port = (server.address() as AddressInfo).port;
      const response = await fetch(`http://127.0.0.1:${port}/prueba?token=secreto`, {
        headers: { "X-Request-Id": "trace-123", Cookie: "sesion=no-debe-salir" },
      });
      expect(response.headers.get("x-request-id")).toBe("trace-123");

      await vi.waitFor(() => expect(output).toHaveBeenCalledOnce());
      const entry = JSON.parse(String(output.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(entry).toMatchObject({
        level: "info",
        event: "http_request",
        requestId: "trace-123",
        method: "GET",
        status: 200,
      });
      expect(JSON.stringify(entry)).not.toContain("sesion=no-debe-salir");
      expect(JSON.stringify(entry)).not.toContain("secreto");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("sustituye identificadores manipulados", async () => {
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const app = express();
    app.use(observeRequest);
    app.get("/", (_req, res) => res.sendStatus(204));
    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));

    try {
      const port = (server.address() as AddressInfo).port;
      const response = await fetch(`http://127.0.0.1:${port}/`, {
        headers: { "X-Request-Id": "id manipulado con espacios" },
      });
      expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
      await vi.waitFor(() => expect(output).toHaveBeenCalledOnce());
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
