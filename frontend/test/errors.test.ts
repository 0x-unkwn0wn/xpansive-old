/**
 * La traduccion de fallos del cliente.
 *
 * Es lo que hace que las seis vistas cuenten un fallo de la misma manera. Si
 * `asApiError` dejara de envolver, el 422 perderia el informe por el camino y el
 * revisor veria "no se pudo completar" sin saber que regla le bloquea.
 */
import { describe, expect, it, vi } from "vitest";
import {
  api,
  ApiError,
  NO_RESPONSE,
  SESSION_EXPIRED_EVENT,
  asApiError,
  describeError,
} from "../src/api/client.js";

describe("asApiError", () => {
  it("no toca un ApiError: conserva status, code y el informe del 422", () => {
    const original = new ApiError(422, "validation_blocked", "Hay errores.", {
      report: { errorCount: 1 },
    });

    const wrapped = asApiError(original);

    expect(wrapped).toBe(original);
    expect(wrapped.report).toEqual({ errorCount: 1 });
  });

  it("envuelve un Error cualquiera conservando su mensaje", () => {
    const wrapped = asApiError(new TypeError("x.map no es una funcion"));

    expect(wrapped).toBeInstanceOf(ApiError);
    expect(wrapped.status).toBe(NO_RESPONSE);
    expect(wrapped.code).toBe("client_error");
    expect(wrapped.message).toBe("x.map no es una funcion");
  });

  it("da un mensaje propio cuando lo lanzado no dice nada util", () => {
    for (const nada of [undefined, null, "", new Error("")]) {
      expect(asApiError(nada).message).not.toBe("");
    }
  });

  it("un ApiError sin details no finge tener informe", () => {
    expect(new ApiError(409, "conflict", "Choca.").report).toBeNull();
  });
});

describe("describeError", () => {
  it("da un solo texto de respaldo, venga el fallo de donde venga", () => {
    // La razon de existir de la funcion: antes cada vista inventaba el suyo, y
    // seis textos distintos para la misma causa informan de por donde paso el
    // error, no de que paso.
    expect(describeError(undefined)).toBe(describeError({ raro: true }));
  });

  it("prefiere siempre el mensaje del backend", () => {
    const message = "El concepto destino esta deprecado.";
    expect(describeError(new ApiError(409, "conflict", message))).toBe(message);
  });
});

describe("sesion caducada", () => {
  it("un 401 de escritura avisa al shell y da un mensaje util", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { code: "unauthorized", message: "Hace falta una sesion para esto." },
    }), { status: 401, headers: { "Content-Type": "application/json" } })));
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);

    await expect(api.createDomain({ code: "sec", name: "Seguridad" })).rejects.toMatchObject({
      status: 401,
      message: "Tu sesion ha caducado o se ha cerrado. Vuelve a entrar para continuar.",
    });
    expect(expired).toHaveBeenCalledOnce();

    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
    vi.unstubAllGlobals();
  });
});
