/**
 * El contrato de errores de la API.
 *
 * Los demas tests llaman al motor directamente y comprueban `status` y `code`
 * del AppError. Este es el unico que pasa por HTTP, porque lo que se protege
 * aqui no es la logica sino **la forma**: que todo error, venga de donde venga
 * (una regla del motor, el enrutador, el parser de JSON de Express), salga
 * exactamente igual y con el codigo que le corresponde.
 *
 * Un cliente que tenga que distinguir sobres segun por donde fallo la peticion
 * acabara tratando los errores como texto libre.
 *
 * Sin supertest: `createApp()` sobre un puerto efimero y el fetch de Node basta.
 */
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { closeDb } from "../src/db/client.js";
import type { CurrentUser } from "../src/engine/users.js";
import {
  createPayload,
  sessionCookie,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";
import { SESSION_COOKIE } from "../src/api/cookies.js";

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

interface CallOptions {
  /** Abre una sesion para ese usuario y manda su cookie. */
  user?: CurrentUser;
  /** Cookie cruda, para probar una sesion que no vale. */
  cookie?: string;
  body?: unknown;
  /** Cuerpo crudo, para probar el JSON mal formado. */
  rawBody?: string;
}

async function call(
  method: "GET" | "POST" | "PATCH",
  path: string,
  options: CallOptions = {},
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.user !== undefined) {
    headers["Cookie"] = await sessionCookie(options.user);
  } else if (options.cookie !== undefined) {
    headers["Cookie"] = options.cookie;
  }
  if (options.body !== undefined || options.rawBody !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.rawBody !== undefined
      ? { body: options.rawBody }
      : options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
  });

  return { status: response.status, body: await response.json() };
}

/**
 * Comprueba el sobre y devuelve el error para seguir afirmando sobre el.
 *
 * Exige que `error` sea la UNICA clave de primer nivel: un error que ademas
 * devolviera datos invitaria a que alguien los leyera, y entonces la forma de la
 * respuesta dependeria de por que fallo.
 */
function expectEnvelope(response: Response): {
  code: string;
  message: string;
  details?: Record<string, unknown>;
} {
  expect(Object.keys(response.body as object)).toEqual(["error"]);

  const { error } = response.body as {
    error: { code: string; message: string; details?: Record<string, unknown> };
  };

  expect(typeof error.code).toBe("string");
  expect(error.code).not.toBe("");
  expect(typeof error.message).toBe("string");
  expect(error.message).not.toBe("");

  return error;
}

/** Abre una propuesta valida por HTTP y devuelve su id. */
async function openProposal(
  author: CurrentUser,
  slug: string,
): Promise<string> {
  const response = await call("POST", "/api/proposals", {
    user: author,
    body: { kind: "create_concept", payload: createPayload(fx, { slug }) },
  });

  expect(response.status).toBe(201);
  return (response.body as { id: string }).id;
}

describe("el sobre de error", () => {
  it("401 al escribir sin sesion", async () => {
    const response = await call("POST", "/api/proposals", {
      body: { kind: "create_concept", payload: createPayload(fx) },
    });

    expect(response.status).toBe(401);
    expect(expectEnvelope(response).code).toBe("unauthorized");
  });

  it("401 al escribir con una sesion que no existe", async () => {
    const response = await call("POST", "/api/proposals", {
      cookie: `${SESSION_COOKIE}=token-que-nadie-emitio`,
      body: { kind: "create_concept", payload: createPayload(fx) },
    });

    expect(response.status).toBe(401);
    expect(expectEnvelope(response).code).toBe("unauthorized");
  });

  it("una sesion que no vale NO rompe la lectura", async () => {
    // Leer es publico y anonimo. Devolver 401 a quien solo queria leer, porque
    // su cookie caduco anoche, seria castigarle por haber tenido cuenta: la
    // sesion invalida se ignora y la peticion sigue como anonima.
    for (const cookie of [
      `${SESSION_COOKIE}=token-que-nadie-emitio`,
      `${SESSION_COOKIE}=`,
      "otra_cookie=algo",
    ]) {
      const response = await call("GET", "/api/domains", { cookie });
      expect(response.status).toBe(200);
    }
  });

  it("400 cuando falta un campo obligatorio del cuerpo", async () => {
    const response = await call("POST", "/api/proposals", {
      user: fx.users.author,
      body: { kind: "create_concept" },
    });

    expect(response.status).toBe(400);
    expect(expectEnvelope(response).code).toBe("bad_request");
  });

  it("400 cuando un filtro no vale", async () => {
    const response = await call("GET", "/api/proposals?status=inventado", {
      user: fx.users.author,
    });

    expect(response.status).toBe(400);
    expect(expectEnvelope(response).code).toBe("bad_request");
  });

  it("400 cuando el cuerpo no es JSON valido", async () => {
    // Lo lanza express.json(), no una ruta. Sin traducirlo saldria como 500, que
    // seria culpar al servidor de algo que mando mal el cliente.
    const response = await call("POST", "/api/proposals", {
      user: fx.users.author,
      rawBody: "{esto no es json",
    });

    expect(response.status).toBe(400);
    expect(expectEnvelope(response).code).toBe("bad_request");
  });

  it("403 cuando el rol no permite la accion", async () => {
    const id = await openProposal(fx.users.author, "sin-permiso");

    const response = await call("POST", `/api/proposals/${id}/merge`, {
      user: fx.users.otherAuthor,
    });

    expect(response.status).toBe(403);
    expect(expectEnvelope(response).code).toBe("forbidden");
  });

  it("403 al revisar la propuesta de uno mismo, aun siendo admin", async () => {
    const id = await openProposal(fx.users.admin, "mi-propia-propuesta");

    const response = await call("POST", `/api/proposals/${id}/reviews`, {
      user: fx.users.admin,
      body: { decision: "approve" },
    });

    expect(response.status).toBe(403);
    expect(expectEnvelope(response).code).toBe("forbidden");
  });

  it("404 con una propuesta que no existe, se lea o se revise", async () => {
    const missing = randomUUID();

    // La misma condicion tiene que dar el mismo codigo en las tres rutas: leer
    // devolvia 404 y revisar o fusionar devolvian 409, que hacia parecer un
    // choque de estado lo que era un recurso ausente.
    for (const response of [
      await call("GET", `/api/proposals/${missing}`, {
        user: fx.users.author,
      }),
      await call("POST", `/api/proposals/${missing}/reviews`, {
        user: fx.users.reviewer,
        body: { decision: "approve" },
      }),
      await call("POST", `/api/proposals/${missing}/merge`, {
        user: fx.users.reviewer,
      }),
    ]) {
      expect(response.status).toBe(404);
      expect(expectEnvelope(response).code).toBe("not_found");
    }
  });

  it("404 con el mismo sobre en una ruta que no existe", async () => {
    // Lo responde el manejador de "ruta no encontrada", que es el que mas facil
    // se desviaria: no pasa por ninguna regla del motor.
    const response = await call("GET", "/api/no-existe-esta-ruta");

    expect(response.status).toBe(404);
    expect(expectEnvelope(response).code).toBe("not_found");
  });

  it("409 al fusionar algo que no esta aprobado", async () => {
    const id = await openProposal(fx.users.author, "sin-aprobar");

    const response = await call("POST", `/api/proposals/${id}/merge`, {
      user: fx.users.reviewer,
    });

    expect(response.status).toBe(409);
    expect(expectEnvelope(response).code).toBe("conflict");
  });

  it("422 con el informe dentro cuando la revalidacion del merge falla", async () => {
    // Dos propuestas que quieren el mismo slug. Las dos son validas al abrirse;
    // la segunda deja de serlo en cuanto la primera se fusiona.
    const first = await openProposal(fx.users.author, "carrera");
    const second = await openProposal(fx.users.otherAuthor, "carrera");

    for (const id of [first, second]) {
      const review = await call("POST", `/api/proposals/${id}/reviews`, {
        user: fx.users.reviewer,
        body: { decision: "approve" },
      });
      expect(review.status).toBe(201);
    }

    expect((await call("POST", `/api/proposals/${first}/merge`, {
      user: fx.users.reviewer,
    })).status).toBe(200);

    const response = await call("POST", `/api/proposals/${second}/merge`, {
      user: fx.users.reviewer,
    });

    expect(response.status).toBe(422);
    const error = expectEnvelope(response);
    expect(error.code).toBe("validation_blocked");

    // El 422 es el unico que lleva carga util: sin el informe, el revisor sabe
    // que no puede fusionar pero no por que.
    const report = error.details?.["report"] as { errorCount: number } | undefined;
    expect(report?.errorCount).toBe(1);
  });
});
