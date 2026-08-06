/**
 * Sesiones, cuentas y la frontera entre leer y escribir.
 *
 * Lo que se protege aqui es una afirmacion del producto: **leer es publico y
 * anonimo; escribir exige cuenta**. Es facil de romper por accidente — basta con
 * anadir una ruta nueva y olvidar `requireUser`, o al reves, exigir sesion en
 * algo que se consultaba sin ella — asi que se comprueba por HTTP y ruta a ruta,
 * no llamando al motor.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { SESSION_COOKIE } from "../src/api/cookies.js";
import { closeDb, db } from "../src/db/client.js";
import { createSession } from "../src/engine/sessions.js";
import {
  TEST_PASSWORD,
  createPayload,
  sessionCookie,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";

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

interface Result {
  status: number;
  body: unknown;
  /** Cabeceras Set-Cookie tal cual: lo que se comprueba son sus atributos. */
  setCookie: string[];
}

async function call(
  method: "GET" | "POST" | "PATCH",
  path: string,
  options: { cookie?: string; body?: unknown } = {},
): Promise<Result> {
  const headers: Record<string, string> = {};
  if (options.cookie !== undefined) headers["Cookie"] = options.cookie;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  return {
    status: response.status,
    body: response.status === 204 ? null : await response.json(),
    setCookie: response.headers.getSetCookie(),
  };
}

/** Extrae `nombre=valor` de un Set-Cookie para poder reenviarlo. */
function cookieFrom(result: Result): string {
  const header = result.setCookie.find((value) => value.startsWith(`${SESSION_COOKIE}=`));
  expect(header).toBeDefined();
  return header!.split(";")[0]!;
}

async function login(identifier: string, password = TEST_PASSWORD): Promise<Result> {
  return call("POST", "/api/auth/login", { body: { identifier, password } });
}

describe("entrar", () => {
  it("devuelve el usuario y deja una cookie de sesion", async () => {
    const result = await login("autor");

    expect(result.status).toBe(200);
    expect((result.body as { user: { username: string } }).user.username).toBe("autor");

    const header = result.setCookie.find((v) => v.startsWith(`${SESSION_COOKIE}=`));
    expect(header).toBeDefined();
    // httpOnly para que ningun script pueda leerla; SameSite=Lax para que el
    // navegador no la adjunte en peticiones nacidas en otro sitio, que es la
    // defensa CSRF de esta API.
    expect(header!.toLowerCase()).toContain("httponly");
    expect(header!.toLowerCase()).toContain("samesite=lax");
  });

  it("acepta tambien el email", async () => {
    const result = await login("autor@test.local");
    expect(result.status).toBe(200);
  });

  it("el token no viaja en el cuerpo", async () => {
    // Devolverlo ademas en el JSON anularia el httpOnly de la cookie: el token
    // volveria a estar al alcance de cualquier script de la pagina.
    const result = await login("autor");
    expect(JSON.stringify(result.body)).not.toContain(
      cookieFrom(result).slice(SESSION_COOKIE.length + 1),
    );
  });

  it("401 con la contrasena equivocada", async () => {
    const result = await login("autor", "no-es-esta-contrasena");
    expect(result.status).toBe(401);
    expect(result.setCookie).toHaveLength(0);
  });

  it("no distingue una cuenta inexistente de una contrasena mala", async () => {
    // Si los mensajes difirieran, el formulario de login seria un buscador de
    // cuentas validas.
    const missing = await login("no-existe-esta-cuenta");
    const wrong = await login("autor", "no-es-esta-contrasena");

    expect(missing.status).toBe(401);
    expect((missing.body as { error: { message: string } }).error.message).toBe(
      (wrong.body as { error: { message: string } }).error.message,
    );
  });

  it("401 si la cuenta no tiene contrasena configurada", async () => {
    // Una cuenta sin `password_hash` existe en el grafo y firma versiones, pero
    // no puede entrar. Es el estado de las cuentas anteriores a la migracion.
    await db
      .updateTable("app_user")
      .set({ password_hash: null })
      .where("id", "=", fx.users.author.id)
      .execute();

    expect((await login("autor")).status).toBe(401);
  });
});

describe("la sesion", () => {
  it("ignora una cookie con escapes invalidos en vez de responder 500", async () => {
    const result = await call("GET", "/api/auth/me", {
      cookie: `${SESSION_COOKIE}=%E0%A4%A`,
    });

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ user: null });
  });

  it("deja escribir, y salir la invalida", async () => {
    const cookie = cookieFrom(await login("autor"));

    const created = await call("POST", "/api/proposals", {
      cookie,
      body: { kind: "create_concept", payload: createPayload(fx, { slug: "con-sesion" }) },
    });
    expect(created.status).toBe(201);

    expect((await call("POST", "/api/auth/logout", { cookie })).status).toBe(204);

    // La fila de la sesion ya no existe, asi que la misma cookie no vale: es la
    // diferencia con un JWT, que seguiria siendo valido hasta caducar.
    const after = await call("POST", "/api/proposals", {
      cookie,
      body: { kind: "create_concept", payload: createPayload(fx, { slug: "tras-salir" }) },
    });
    expect(after.status).toBe(401);
  });

  it("una sesion caducada no vale", async () => {
    const { token } = await createSession(fx.users.author.id);

    // Se envejece la sesion entera, no solo su caducidad: el CHECK de la tabla
    // exige `expires_at > created_at`, asi que una fila "caducada al nacer" ni
    // siquiera se puede escribir. Caducar no es la forma de revocar — eso es
    // borrar la fila —, es lo que le pasa a una sesion vieja.
    const day = 24 * 60 * 60 * 1000;
    await db
      .updateTable("user_session")
      .set({
        created_at: new Date(Date.now() - 8 * day),
        last_seen_at: new Date(Date.now() - 8 * day),
        expires_at: new Date(Date.now() - day),
      })
      .execute();

    const result = await call("POST", "/api/proposals", {
      cookie: `${SESSION_COOKIE}=${token}`,
      body: { kind: "create_concept", payload: createPayload(fx, { slug: "caducada" }) },
    });

    expect(result.status).toBe(401);
  });

  it("/auth/me responde 200 con user null cuando no hay nadie", async () => {
    // No tener cuenta es el estado normal de un visitante. Un 401 obligaria al
    // frontend a tratar como error lo que es la respuesta esperada.
    const result = await call("GET", "/api/auth/me");
    expect(result.status).toBe(200);
    expect((result.body as { user: unknown }).user).toBeNull();
  });

  it("/auth/me dice quien eres con sesion", async () => {
    const cookie = cookieFrom(await login("revisor"));
    const result = await call("GET", "/api/auth/me", { cookie });

    expect((result.body as { user: { role: string } }).user.role).toBe("reviewer");
  });
});

describe("leer sin cuenta", () => {
  it("el grafo vigente es publico", async () => {
    // Solo se expone el conocimiento publicado vigente, no el proceso editorial
    // que lo produjo.
    for (const path of [
      "/api/domains",
      "/api/concepts",
      "/api/relations",
      "/api/relation-types",
      "/api/concept-kinds",
      "/api/graph",
      `/api/domains/${fx.domainCode}/routes`,
      "/api/validation-rules",
    ]) {
      const result = await call("GET", path);
      expect(result.status, `deberia ser publico: ${path}`).toBe(200);
    }
  });

  it("la historia exige una sesion", async () => {
    for (const path of [
      "/api/events",
      "/api/concepts/cualquiera/versions",
      "/api/relations/00000000-0000-0000-0000-000000000001/versions",
    ]) {
      const result = await call("GET", path);
      expect(result.status, `deberia exigir sesion: ${path}`).toBe(401);
    }
  });

  it("las propuestas exigen una sesion", async () => {
    const cookie = cookieFrom(await login("autor"));
    const created = await call("POST", "/api/proposals", {
      cookie,
      body: { kind: "create_concept", payload: createPayload(fx, { slug: "mirona" }) },
    });
    const id = (created.body as { id: string }).id;

    expect((await call("GET", "/api/proposals")).status).toBe(401);
    expect((await call("GET", `/api/proposals/${id}`)).status).toBe(401);
  });
});

describe("escribir sin cuenta", () => {
  it("401 en todas las rutas que cambian algo", async () => {
    const cookie = cookieFrom(await login("autor"));
    const created = await call("POST", "/api/proposals", {
      cookie,
      body: { kind: "create_concept", payload: createPayload(fx, { slug: "intocable" }) },
    });
    const id = (created.body as { id: string }).id;

    const writes: Array<[("POST" | "PATCH"), string, unknown?]> = [
      ["POST", "/api/proposals", { kind: "create_concept", payload: createPayload(fx) }],
      ["PATCH", `/api/proposals/${id}`, { payload: createPayload(fx) }],
      // Revalidar tampoco: no cambia el grafo, pero reescribe el informe.
      ["POST", `/api/proposals/${id}/validate`],
      ["POST", `/api/proposals/${id}/reviews`, { decision: "approve" }],
      ["POST", `/api/proposals/${id}/merge`],
      ["POST", "/api/users", {
        username: "colada",
        email: "colada@test.local",
        password: "una-contrasena-larga",
      }],
    ];

    for (const [method, path, body] of writes) {
      const result = await call(method, path, body === undefined ? {} : { body });
      expect(result.status, `deberia exigir sesion: ${method} ${path}`).toBe(401);
    }
  });
});

describe("cuentas", () => {
  it("solo un admin las lista y las crea", async () => {
    const contributor = await sessionCookie(fx.users.author);
    const admin = await sessionCookie(fx.users.admin);

    expect((await call("GET", "/api/users")).status).toBe(401);
    expect((await call("GET", "/api/users", { cookie: contributor })).status).toBe(403);
    expect((await call("GET", "/api/users", { cookie: admin })).status).toBe(200);

    const rejected = await call("POST", "/api/users", {
      cookie: contributor,
      body: {
        username: "intruso",
        email: "intruso@test.local",
        password: "una-contrasena-larga",
      },
    });
    expect(rejected.status).toBe(403);
  });

  it("la cuenta creada por un admin entra y arranca como contributor", async () => {
    const admin = await sessionCookie(fx.users.admin);

    const created = await call("POST", "/api/users", {
      cookie: admin,
      body: {
        username: "nueva",
        email: "nueva@test.local",
        password: "una-contrasena-larga",
      },
    });

    expect(created.status).toBe(201);
    // El rol por defecto es el menos poderoso: dar permisos de revision se hace
    // a proposito, no por omision.
    expect((created.body as { role: string }).role).toBe("contributor");

    const entered = await login("nueva", "una-contrasena-larga");
    expect(entered.status).toBe(200);
  });

  it("rechaza una contrasena demasiado corta", async () => {
    const admin = await sessionCookie(fx.users.admin);

    const result = await call("POST", "/api/users", {
      cookie: admin,
      body: { username: "corta", email: "corta@test.local", password: "abc" },
    });

    expect(result.status).toBe(400);
  });

  it("409 legible si el nombre ya existe", async () => {
    const admin = await sessionCookie(fx.users.admin);

    const result = await call("POST", "/api/users", {
      cookie: admin,
      body: {
        username: "autor",
        email: "otro-autor@test.local",
        password: "una-contrasena-larga",
      },
    });

    expect(result.status).toBe(409);
    expect((result.body as { error: { code: string } }).error.code).toBe("conflict");
  });

  it("nunca devuelve el hash de la contrasena", async () => {
    const admin = await sessionCookie(fx.users.admin);
    const listed = await call("GET", "/api/users", { cookie: admin });

    expect(JSON.stringify(listed.body)).not.toContain("scrypt$");
    // Lo que si se dice es si la cuenta puede entrar, que es el dato util.
    expect((listed.body as { items: Array<{ canSignIn: boolean }> }).items[0]?.canSignIn)
      .toBe(true);
  });

  it("un admin cambia roles, restablece claves y revoca las sesiones", async () => {
    const admin = await sessionCookie(fx.users.admin);
    const oldSession = await sessionCookie(fx.users.author);

    const updated = await call("PATCH", `/api/users/${fx.users.author.id}`, {
      cookie: admin,
      body: { role: "reviewer", password: "contrasena-nueva-segura" },
    });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ role: "reviewer", canSignIn: true });
    expect((await call("GET", "/api/auth/me", { cookie: oldSession })).body)
      .toEqual({ user: null });
    expect((await login("autor", TEST_PASSWORD)).status).toBe(401);
    expect((await login("autor", "contrasena-nueva-segura")).status).toBe(200);
  });

  it("desactiva el acceso y no permite desactivar al ultimo admin", async () => {
    const admin = await sessionCookie(fx.users.admin);
    const disabled = await call("PATCH", `/api/users/${fx.users.author.id}`, {
      cookie: admin,
      body: { canSignIn: false },
    });
    expect(disabled.body).toMatchObject({ canSignIn: false });
    expect((await login("autor")).status).toBe(401);

    const lastAdmin = await call("PATCH", `/api/users/${fx.users.admin.id}`, {
      cookie: admin,
      body: { canSignIn: false },
    });
    expect(lastAdmin.status).toBe(409);
  });

  it("archiva una cuenta de forma reversible y revoca sus sesiones", async () => {
    const admin = await sessionCookie(fx.users.admin);
    const oldSession = await sessionCookie(fx.users.author);

    const archived = await call("PATCH", `/api/users/${fx.users.author.id}`, {
      cookie: admin,
      body: { archived: true },
    });
    expect(archived.status).toBe(200);
    expect(archived.body).toMatchObject({ archived: true, canSignIn: false });
    expect((await call("GET", "/api/auth/me", { cookie: oldSession })).body)
      .toEqual({ user: null });
    expect((await login("autor")).status).toBe(401);

    const restored = await call("PATCH", `/api/users/${fx.users.author.id}`, {
      cookie: admin,
      body: { archived: false },
    });
    expect(restored.status).toBe(200);
    expect(restored.body).toMatchObject({ archived: false, canSignIn: true });
    expect((await login("autor")).status).toBe(200);
  });

  it("no permite archivar al ultimo admin", async () => {
    const admin = await sessionCookie(fx.users.admin);
    const result = await call("PATCH", `/api/users/${fx.users.admin.id}`, {
      cookie: admin,
      body: { archived: true },
    });
    expect(result.status).toBe(409);
  });

  it("ningun otro admin puede modificar una cuenta protegida", async () => {
    await db.updateTable("app_user")
      .set({ is_protected: true })
      .where("id", "=", fx.users.admin.id)
      .execute();
    await db.updateTable("app_user")
      .set({ role: "admin" })
      .where("id", "=", fx.users.reviewer.id)
      .execute();
    const otherAdmin = await sessionCookie(fx.users.reviewer);

    for (const body of [
      { username: "otro-nombre" },
      { email: "otro-email@test.local" },
      { bio: "otra bio" },
      { role: "reviewer" },
      { password: "otra-contrasena-larga" },
      { canSignIn: false },
      { archived: true },
    ]) {
      const result = await call("PATCH", `/api/users/${fx.users.admin.id}`, {
        cookie: otherAdmin,
        body,
      });
      expect(result.status).toBe(403);
    }
  });
});

describe("cambiar la contrasena", () => {
  it("usa la sesion vigente y cierra todas las sesiones abiertas", async () => {
    const first = cookieFrom(await login("autor"));
    const second = cookieFrom(await login("autor"));

    const changed = await call("POST", "/api/auth/password", {
      cookie: first,
      body: { newPassword: "otra-contrasena-larga" },
    });
    expect(changed.status).toBe(204);

    // Las dos sesiones caen, no solo la que hizo el cambio: si la contrasena se
    // cambia porque alguien mas la sabia, dejar viva la otra vaciaria el gesto.
    for (const cookie of [first, second]) {
      expect((await call("GET", "/api/auth/me", { cookie })).body).toEqual({ user: null });
    }

    expect((await login("autor", TEST_PASSWORD)).status).toBe(401);
    expect((await login("autor", "otra-contrasena-larga")).status).toBe(200);
  });

  it("revierte tambien el hash si falla la revocacion de sesiones", async () => {
    const cookie = cookieFrom(await login("autor"));

    await sql`
      CREATE OR REPLACE FUNCTION fail_session_revoke() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'fallo de prueba al revocar';
      END;
      $$ LANGUAGE plpgsql
    `.execute(db);
    await sql`
      CREATE TRIGGER test_fail_session_revoke
      BEFORE DELETE ON user_session
      FOR EACH ROW EXECUTE FUNCTION fail_session_revoke()
    `.execute(db);

    try {
      const result = await call("POST", "/api/auth/password", {
        cookie,
        body: { newPassword: "otra-contrasena-larga" },
      });
      expect(result.status).toBe(500);
    } finally {
      await sql`DROP TRIGGER IF EXISTS test_fail_session_revoke ON user_session`.execute(db);
      await sql`DROP FUNCTION IF EXISTS fail_session_revoke()`.execute(db);
    }

    expect((await login("autor", TEST_PASSWORD)).status).toBe(200);
    expect((await login("autor", "otra-contrasena-larga")).status).toBe(401);
  });
});

describe("perfil propio", () => {
  it("permite editar username, email y bio sin tocar permisos", async () => {
    const cookie = await sessionCookie(fx.users.author);
    const updated = await call("PATCH", "/api/auth/profile", {
      cookie,
      body: {
        username: "autor-editado",
        email: "perfil@test.local",
        bio: "Mantengo conceptos de sistemas y redes.",
      },
    });

    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      username: "autor-editado",
      email: "perfil@test.local",
      bio: "Mantengo conceptos de sistemas y redes.",
      role: "contributor",
    });
  });

  it("rechaza que el perfil intente cambiar su rol", async () => {
    const cookie = await sessionCookie(fx.users.author);
    const result = await call("PATCH", "/api/auth/profile", {
      cookie,
      body: { role: "admin" },
    });
    expect(result.status).toBe(400);
  });
});

/**
 * NINGUNA CUENTA PUEDE RECLAMAR LA IDENTIDAD DE OTRA.
 *
 * El login busca por `lower(username) = $1 OR lower(email) = $1`, asi que la
 * unicidad tiene que valer con esa misma forma: sin distinguir mayusculas y sin
 * dejar que un email caiga en el espacio de los usernames. Mientras no fue asi,
 * cualquiera con cuenta podia poner como email el username de la cuenta
 * propietaria: la consulta devolvia dos filas, se quedaba con la que Postgres
 * sacara primero y el admin recibia un 401 con su contrasena correcta.
 *
 * Los tres tests de abajo son las tres puertas por las que se entraba.
 */
describe("unicidad de la identidad de una cuenta", () => {
  it("no deja poner como email el username de otra cuenta", async () => {
    const cookie = await sessionCookie(fx.users.author);
    const result = await call("PATCH", "/api/auth/profile", {
      cookie,
      body: { email: fx.users.admin.username },
    });

    // 400 y no 409: un username no es una direccion de correo, asi que el
    // rechazo es de forma y ni siquiera llega a consultarse la base.
    expect(result.status).toBe(400);
  });

  it("no deja duplicar un username cambiando las mayusculas", async () => {
    const cookie = await sessionCookie(fx.users.author);
    const result = await call("PATCH", "/api/auth/profile", {
      cookie,
      body: { username: fx.users.admin.username.toUpperCase() },
    });

    expect(result.status).toBe(409);
  });

  it("no deja crear una cuenta con el email de otra en otras mayusculas", async () => {
    const cookie = await sessionCookie(fx.users.admin);
    const result = await call("POST", "/api/users", {
      cookie,
      body: {
        username: "cuenta-nueva",
        email: fx.users.author.email.toUpperCase(),
        password: "una-contrasena-larga",
      },
    });

    expect(result.status).toBe(409);
  });

  /**
   * El otro lado del arreglo: con la identidad ya separada, entrar por email
   * sigue funcionando y da la cuenta correcta — no una cualquiera de las que
   * casaban.
   */
  it("entrar por email devuelve la cuenta de ese email", async () => {
    const result = await login(fx.users.reviewer.email, TEST_PASSWORD);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      user: { username: fx.users.reviewer.username, role: "reviewer" },
    });
  });
});
