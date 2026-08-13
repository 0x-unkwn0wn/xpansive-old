/**
 * El documento OpenAPI publico no describe la superficie de administracion a
 * quien no tiene sesion de admin: menos reconocimiento gratuito de que existe
 * `/users`, `/admin/*` o las altas de catalogo, y de la forma exacta de sus
 * campos. Esto NO es el control de acceso -eso lo hace cada ruta en el
 * servidor con `assertIsAdmin`, sesion o no- asi que el ultimo test de este
 * fichero comprueba que sigue vigente aunque el documento cambie.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { closeDb } from "../src/db/client.js";
import { setupFixtures, sessionCookie, type Fixtures } from "./helpers/fixtures.js";

let fx: Fixtures;
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(async () => {
  fx = await setupFixtures();
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await closeDb();
});

/** Paths que solo existen en el documento para quien tiene sesion de admin. */
const ADMIN_ONLY_PATHS = [
  "/admin/system-status",
  "/admin/audit-log",
  "/users",
  "/users/{id}",
  "/domains/{code}",
];

async function fetchOpenApi(cookie?: string): Promise<Record<string, unknown>> {
  const response = await fetch(
    `${baseUrl}/api/openapi.json`,
    cookie === undefined ? undefined : { headers: { Cookie: cookie } },
  );
  expect(response.status).toBe(200);
  return (await response.json()) as Record<string, unknown>;
}

function operations(paths: Record<string, unknown>, path: string): Record<string, unknown> {
  return (paths[path] ?? {}) as Record<string, unknown>;
}

describe("documento OpenAPI publico", () => {
  it("no describe la superficie de administracion sin sesion", async () => {
    const doc = await fetchOpenApi();
    const paths = doc["paths"] as Record<string, unknown>;

    for (const path of ADMIN_ONLY_PATHS) {
      expect(paths[path], `no deberia aparecer: ${path}`).toBeUndefined();
    }

    // Estos paths mezclan lectura publica y alta de admin: solo debe faltar
    // el metodo que escribe, no el path entero.
    expect(operations(paths, "/knowledge-spaces")["get"]).toBeDefined();
    expect(operations(paths, "/knowledge-spaces")["post"]).toBeUndefined();
    expect(operations(paths, "/domains")["get"]).toBeDefined();
    expect(operations(paths, "/domains")["post"]).toBeUndefined();
    expect(operations(paths, "/concept-kinds")["get"]).toBeDefined();
    expect(operations(paths, "/concept-kinds")["post"]).toBeUndefined();
  });

  it("tampoco la describe con sesion de un rol que no es admin", async () => {
    const cookie = await sessionCookie(fx.users.author);
    const doc = await fetchOpenApi(cookie);
    const paths = doc["paths"] as Record<string, unknown>;

    for (const path of ADMIN_ONLY_PATHS) {
      expect(paths[path], `no deberia aparecer: ${path}`).toBeUndefined();
    }
  });

  it("la describe completa con sesion de admin", async () => {
    const cookie = await sessionCookie(fx.users.admin);
    const doc = await fetchOpenApi(cookie);
    const paths = doc["paths"] as Record<string, unknown>;

    for (const path of ADMIN_ONLY_PATHS) {
      expect(paths[path], `deberia aparecer: ${path}`).toBeDefined();
    }
    expect(operations(paths, "/knowledge-spaces")["post"]).toBeDefined();
    expect(operations(paths, "/domains")["post"]).toBeDefined();
    expect(operations(paths, "/concept-kinds")["post"]).toBeDefined();
  });

  it("nunca deja pasar la marca interna x-admin-only al cliente", async () => {
    const cookie = await sessionCookie(fx.users.admin);
    const doc = await fetchOpenApi(cookie);
    expect(JSON.stringify(doc)).not.toContain("x-admin-only");
  });

  it("el control de acceso real vive en el servidor, no en el documento", async () => {
    // Aunque el documento publico ya no describa /users, la ruta real sigue
    // rechazando a quien no tiene sesion exactamente igual que antes: quitarla
    // del documento no es lo que la protege.
    const response = await fetch(`${baseUrl}/api/users`);
    expect(response.status).toBe(401);
  });
});
