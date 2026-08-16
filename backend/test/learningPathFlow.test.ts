import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { closeDb } from "../src/db/client.js";
import { publishConcept, sessionCookie, setupFixtures, type Fixtures } from "./helpers/fixtures.js";

let fx: Fixtures;
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => { fx = await setupFixtures(); });
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); await closeDb(); });

async function call(method: string, path: string, user?: Fixtures["users"]["author"], body?: unknown) {
  const response = await fetch(`${baseUrl}${path}`, { method, headers: {
    ...(user ? { Cookie: await sessionCookie(user) } : {}),
    ...(body ? { "Content-Type": "application/json" } : {}),
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
  // Test HTTP: el contrato concreto se comprueba con matchers en cada caso.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: await response.json() as Record<string, any> };
}

async function payload(slug: string) {
  const concept = await publishConcept(fx, { slug: `${slug}-concepto`, name: "Concepto" });
  return { domain: fx.domainCode, slug, title: "Ruta revisada", description: "Una ruta completa.",
    status: "published", blocks: [{ position: 1, title: "Inicio", intro: "Por que empezar aqui.",
      concepts: [{ conceptId: concept.conceptId, role: "primary", context: "Fundamento", required: true }] }] };
}

describe("rutas versionadas", () => {
  it("crea, revisa y fusiona una ruta sin publicar nada antes del merge", async () => {
    const proposed = await call("POST", "/api/proposals", fx.users.author,
      { kind: "create_path", payload: await payload("ruta-propuesta") });
    expect(proposed.status).toBe(201);
    expect(proposed.body.validationReport).toMatchObject({ ok: true });
    expect((await call("GET", "/api/routes/ruta-propuesta")).status).toBe(404);

    expect((await call("POST", `/api/proposals/${proposed.body.id}/reviews`, fx.users.reviewer,
      { decision: "approve" })).status).toBe(201);
    const merged = await call("POST", `/api/proposals/${proposed.body.id}/merge`, fx.users.reviewer);
    expect(merged.status).toBe(200);
    expect(merged.body.merged).toMatchObject({ entityType: "learning_path", versionNum: 1 });
    const route = await call("GET", "/api/routes/ruta-propuesta");
    expect(route.body).toMatchObject({ slug: "ruta-propuesta", title: "Ruta revisada", totalBlocks: 1 });
  });

  it("edita como version nueva y conserva el evento y la version anterior", async () => {
    const first = await call("POST", "/api/proposals", fx.users.author,
      { kind: "create_path", payload: await payload("ruta-versionada") });
    await call("POST", `/api/proposals/${first.body.id}/reviews`, fx.users.reviewer, { decision: "approve" });
    await call("POST", `/api/proposals/${first.body.id}/merge`, fx.users.reviewer);
    const editedPayload = { ...(await payload("otra-identidad")), slug: "ruta-versionada", title: "Version dos" };
    const edit = await call("POST", "/api/proposals", fx.users.author,
      { kind: "edit_path", targetPathSlug: "ruta-versionada", payload: editedPayload });
    expect(edit.body.validationReport).toMatchObject({ ok: true });
    await call("POST", `/api/proposals/${edit.body.id}/reviews`, fx.users.reviewer, { decision: "approve" });
    const merged = await call("POST", `/api/proposals/${edit.body.id}/merge`, fx.users.reviewer);
    expect(merged.body.merged).toMatchObject({ versionNum: 2, label: "ruta-versionada" });
    expect((await call("GET", "/api/routes/ruta-versionada")).body.title).toBe("Version dos");
  });

  it("bloquea rutas invalidas y cierra las escrituras directas", async () => {
    const invalid = { ...(await payload("ruta-invalida")), blocks: [] };
    const proposed = await call("POST", "/api/proposals", fx.users.author, { kind: "create_path", payload: invalid });
    expect(proposed.body.validationReport).toMatchObject({ ok: false, errorCount: 1 });
    expect((await call("POST", "/api/routes", fx.users.admin, invalid)).status).toBe(409);
  });

  it("persiste conexiones pedagógicas entre apariciones concretas", async () => {
    const firstConcept = await publishConcept(fx, { slug: "edge-source", name: "Origen" });
    const secondConcept = await publishConcept(fx, { slug: "edge-target", name: "Destino" });
    const advanced = {
      domain: fx.domainCode, slug: "ruta-con-bifurcacion", title: "Ruta con bifurcación", description: "Orden parcial.", status: "published",
      blocks: [{ position: 1, title: "Inicio", intro: "", concepts: [
        { conceptId: firstConcept.conceptId, role: "primary", context: "", required: true },
        { conceptId: secondConcept.conceptId, role: "primary", context: "", required: false },
      ] }],
      edges: [{ source: { block: 1, item: 1 }, target: { block: 1, item: 2 }, kind: "alternative", required: false, label: "Desvío opcional" }],
    };
    const proposal = await call("POST", "/api/proposals", fx.users.author, { kind: "create_path", payload: advanced });
    expect(proposal.body.validationReport).toMatchObject({ ok: true });
    await call("POST", `/api/proposals/${proposal.body.id}/reviews`, fx.users.reviewer, { decision: "approve" });
    await call("POST", `/api/proposals/${proposal.body.id}/merge`, fx.users.reviewer);
    const route = await call("GET", "/api/routes/ruta-con-bifurcacion");
    expect(route.body.edges).toEqual([expect.objectContaining({ kind: "alternative", required: false, label: "Desvío opcional" })]);
    expect(route.body.edges[0].sourceItemId).toBe(route.body.blocks[0].concepts[0].id);
    expect(route.body.edges[0].targetItemId).toBe(route.body.blocks[0].concepts[1].id);
  });
});
