/**
 * Alta de dominios y de clasificaciones: la fontaneria que faltaba para que un
 * dominio nuevo se pueda crear y usar sin tocar la base a mano.
 *
 * Lo que se comprueba, mas alla de "responde 201", son las dos fronteras que
 * hacen que esto no sea un CRUD cualquiera:
 *
 *  - **Leer es publico, crear es de admin.** Misma frontera de la fase 7: que
 *    dominios existen se ve desde fuera; darlos de alta no.
 *  - **Un dominio nuevo nace completo.** Antes nacia a medias —sin
 *    clasificaciones propias no podia publicar nada— y declararselas era la otra
 *    mitad obligatoria de crearlo. Desde la 0014 no hay nada que heredar, porque
 *    no hay nada que sea de otro.
 *
 * Sin supertest, igual que errorContract: `createApp()` en un puerto efimero y
 * el fetch de Node bastan.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { closeDb, db } from "../src/db/client.js";
import { listConceptKinds } from "../src/engine/concepts.js";
import { listRelationTypes } from "../src/engine/relations.js";
import type { CurrentUser } from "../src/engine/users.js";
import { sessionCookie, setupFixtures, type Fixtures } from "./helpers/fixtures.js";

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

interface Response {
  status: number;
  body: unknown;
}

/** El mensaje del sobre de error, que es lo unico que se afirma aqui. */
function errorMessage(response: Response): string {
  return (response.body as { error: { message: string } }).error.message;
}

async function call(
  method: "GET" | "POST" | "PATCH" | "PUT",
  path: string,
  options: { user?: CurrentUser; body?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.user !== undefined) {
    headers["Cookie"] = await sessionCookie(options.user);
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  return { status: response.status, body: await response.json().catch(() => null) };
}

describe("crear un dominio", () => {
  it("un admin lo crea y aparece en el catalogo publico", async () => {
    const created = await call("POST", "/api/domains", {
      user: fx.users.admin,
      body: {
        code: "sec",
        name: "Ciberseguridad",
        description: "Protección de sistemas y redes.",
      },
    });

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      code: "sec",
      name: "Ciberseguridad",
      description: "Protección de sistemas y redes.",
      publishedRouteCount: 0,
      conceptCount: 0,
      knowledgeSpace: { code: "computer-science", name: "Computer Science" },
    });

    // Y se lee sin sesion: el catalogo de dominios es publico.
    const listed = await call("GET", "/api/domains");
    expect(listed.status).toBe(200);
    const items = (listed.body as { items: Array<{ code: string; description: string }> }).items;
    expect(items.map((domain) => domain.code)).toContain("sec");
    expect(items.find((domain) => domain.code === "sec")?.description)
      .toBe("Protección de sistemas y redes.");
  });

  it("un admin actualiza la descripción pública", async () => {
    const updated = await call("PATCH", `/api/domains/${fx.domainCode}`, {
      user: fx.users.admin,
      body: { description: "Un recorrido editorial actualizado." },
    });

    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      code: fx.domainCode,
      description: "Un recorrido editorial actualizado.",
    });
  });

  it("nace utilizable: ve todo el vocabulario y todo el catalogo", async () => {
    await call("POST", "/api/domains", {
      user: fx.users.admin,
      body: { code: "sec", name: "Ciberseguridad" },
    });

    // Antes un dominio nuevo nacia incompleto: heredaba solo los tipos
    // genericos del motor y no podia publicar hasta declararse clasificaciones
    // propias. Sin dominios en el conocimiento no queda nada que heredar,
    // porque no hay nada que sea de otro.
    const codes = (await listRelationTypes(db)).map((type) => type.code);
    expect(codes).toContain("relates_to");
    expect(codes).toContain("depends_on");

    const kinds = (await listConceptKinds(db)).map((kind) => kind.code);
    expect(kinds).toContain("abstract_concept");
    expect(kinds).toContain("widget");
  });

  it("409 si el codigo ya existe", async () => {
    const failed = await call("POST", "/api/domains", {
      user: fx.users.admin,
      body: { code: fx.domainCode, name: "Otro nombre" },
    });

    expect(failed.status).toBe(409);
    expect(errorMessage(failed)).toContain(fx.domainCode);
  });

  it("409 si el codigo choca con una seccion de la interfaz", async () => {
    // Deuda de la 0014: al subir el catalogo y el mapa a la raiz, esos segmentos
    // dejaron de estar libres. Un dominio "mapa" tendria sus rutas en una URL
    // que el router nunca alcanza.
    const failed = await call("POST", "/api/domains", {
      user: fx.users.admin,
      body: { code: "mapa", name: "Mapa" },
    });

    expect(failed.status).toBe(409);
    expect(errorMessage(failed)).toContain("/mapa");
  });

  it("400 si el codigo no es un slug: es la URL publica del dominio", async () => {
    const failed = await call("POST", "/api/domains", {
      user: fx.users.admin,
      body: { code: "Ciber Seguridad", name: "Ciberseguridad" },
    });

    expect(failed.status).toBe(400);
  });

  it("401 sin sesion y 403 sin rol de admin", async () => {
    const anonymous = await call("POST", "/api/domains", {
      body: { code: "sec", name: "Ciberseguridad" },
    });
    expect(anonymous.status).toBe(401);

    const reviewer = await call("POST", "/api/domains", {
      user: fx.users.reviewer,
      body: { code: "sec", name: "Ciberseguridad" },
    });
    expect(reviewer.status).toBe(403);
  });
});

describe("administrar la ontología de un espacio", () => {
  const typeBody = {
    label: "Influye en", description: "Influencia explícita.", inverseCode: null,
    isSymmetric: false, isTransitive: false, allowCycles: true, cardinality: "many-to-many",
    group: "causal", direction: "forward", weight: 0.6, inDependencies: false,
    inLearning: false, inSimilarity: true, displayPriority: 20, active: true,
  };

  it("crea, reordena y desactiva sin borrar el tipo", async () => {
    const created = await call("POST", "/api/knowledge-spaces/computer-science/relation-types", {
      user: fx.users.admin, body: { code: "influences", ...typeBody },
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ code: "influences", knowledgeSpace: "computer-science", active: true });

    const updated = await call("PUT", "/api/knowledge-spaces/computer-science/relation-types/influences", {
      user: fx.users.admin, body: { ...typeBody, displayPriority: 3, active: false },
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ code: "influences", displayPriority: 3, active: false });

    const active = await call("GET", "/api/relation-types?knowledgeSpace=computer-science");
    expect((active.body as { items: Array<{ code: string }> }).items.map((item) => item.code)).not.toContain("influences");
    const all = await call("GET", "/api/relation-types?knowledgeSpace=computer-science&includeInactive=true");
    expect((all.body as { items: Array<{ code: string }> }).items.map((item) => item.code)).toContain("influences");
  });
});

describe("espacios de conocimiento", () => {
  it("computer-science contiene todas las áreas existentes", async () => {
    const spaces = await call("GET", "/api/knowledge-spaces");
    expect(spaces.status).toBe(200);
    expect((spaces.body as { items: Array<{ code: string }> }).items.map((item) => item.code))
      .toEqual(["computer-science"]);

    const domains = await call("GET", "/api/domains?knowledgeSpace=computer-science");
    expect(domains.status).toBe(200);
    expect((domains.body as { items: Array<{ knowledgeSpace: { code: string } }> }).items
      .every((item) => item.knowledgeSpace.code === "computer-science")).toBe(true);
  });

  it("un admin puede crear otro espacio vacío y asignarle un área", async () => {
    const space = await call("POST", "/api/knowledge-spaces", {
      user: fx.users.admin,
      body: { code: "engineering", name: "Engineering" },
    });
    expect(space.status).toBe(201);

    const area = await call("POST", "/api/domains", {
      user: fx.users.admin,
      body: { code: "mechanical", name: "Mechanical Engineering", knowledgeSpace: "engineering" },
    });
    expect(area.status).toBe(201);
    expect(area.body).toMatchObject({ knowledgeSpace: { code: "engineering", name: "Engineering" } });

    const listed = await call("GET", "/api/domains?knowledgeSpace=engineering");
    expect((listed.body as { items: Array<{ code: string }> }).items.map((item) => item.code))
      .toEqual(["mechanical"]);
  });
});

describe("declarar una clasificacion", () => {
  const path = () => "/api/concept-kinds";

  it("un admin la crea y la ve todo el catalogo", async () => {
    const response = await call("POST", path(), {
      user: fx.users.admin,
      body: { code: "vulnerability", label: "Vulnerabilidad" },
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      code: "vulnerability",
      label: "Vulnerabilidad",
    });

    // Ya no existen clasificaciones "de un dominio": una nueva amplia el
    // vocabulario de todo el catalogo, porque los conceptos que clasifica son
    // de todos. La cautela que justificaba atarlas a un dominio se quedo sin
    // sujeto al hacerse globales los conceptos.
    expect((await listConceptKinds(db)).map((kind) => kind.code)).toContain(
      "vulnerability",
    );
  });

  it("acepta el guion bajo, que es la convencion que usa el propio seed", async () => {
    const created = await call("POST", path(), {
      user: fx.users.admin,
      body: { code: "security_control", label: "Control de seguridad" },
    });
    expect(created.status).toBe(201);
  });

  it("409 si el codigo ya existe", async () => {
    await call("POST", path(), {
      user: fx.users.admin,
      body: { code: "vulnerability", label: "Vulnerabilidad" },
    });

    const repeated = await call("POST", path(), {
      user: fx.users.admin,
      body: { code: "vulnerability", label: "Otra etiqueta" },
    });
    expect(repeated.status).toBe(409);
  });

  it("409 si el codigo ya lo usa una clasificacion sembrada", async () => {
    const failed = await call("POST", path(), {
      user: fx.users.admin,
      body: { code: "abstract_concept", label: "Concepto abstracto" },
    });

    expect(failed.status).toBe(409);
  });

  it("401 sin sesion y 403 sin rol de admin", async () => {
    const anonymous = await call("POST", path(), {
      body: { code: "vulnerability", label: "Vulnerabilidad" },
    });
    expect(anonymous.status).toBe(401);

    const reviewer = await call("POST", path(), {
      user: fx.users.reviewer,
      body: { code: "vulnerability", label: "Vulnerabilidad" },
    });
    expect(reviewer.status).toBe(403);
  });

  it("leer las clasificaciones sigue siendo publico", async () => {
    const listed = await call("GET", path());
    expect(listed.status).toBe(200);
  });
});
