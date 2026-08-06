/**
 * Sesion y cuentas.
 *
 * `/auth/*` es entrar, salir, saber quien eres y cambiarte la contrasena.
 * `/users` es administrar cuentas, y solo lo toca un admin: aqui no hay registro
 * publico, porque el flujo de revision supone que detras de cada propuesta hay
 * alguien conocido.
 *
 * `GET /users` tambien exige admin. El listado de quien tiene cuenta, con sus
 * roles, es informacion de la organizacion — util para preparar un ataque y de
 * ninguna utilidad para quien viene a leer el grafo.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import type { UserRole } from "../../db/schema.js";
import { changeOwnPassword, logIn } from "../../engine/auth.js";
import { revokeSession } from "../../engine/sessions.js";
import {
  USER_ROLES,
  assertIsAdmin,
  createUser,
  listUsers,
  updateUser,
  updateOwnProfile,
} from "../../engine/users.js";
import { asObject, requireEmail, requireEnum, requireString, requireUuid, rejectUnknownKeys } from "../../lib/parse.js";
import { BadRequestError, UnauthorizedError } from "../../lib/errors.js";
import { clearSessionCookie, setSessionCookie } from "../cookies.js";
import { handler, requireUser } from "../middleware.js";
import type { LoginRateLimiter } from "../loginRateLimit.js";
import { auditAdminAction } from "../../engine/adminAudit.js";

export const authRouter = Router();

authRouter.post(
  "/auth/login",
  handler(async (req, res) => {
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["identifier", "password"], "body");

    // Sin limites de longitud propios de un slug: una contrasena puede ser
    // cualquier cosa. `assertPasswordAcceptable` ya acota por arriba al crearla,
    // y aqui lo que llegue de mas simplemente no coincidira con ningun hash.
    const identifier = requireString(body, "identifier", { max: 200 });
    const password = requireString(body, "password", { max: 500 });

    const limiter = req.app.locals.loginRateLimiter as LoginRateLimiter;
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";

    // Solo el cubo de IP se consulta antes: corta al que insiste sin hacerle
    // pagar un scrypt. El del identificador se mira despues del fallo, para que
    // llenarlo no sirva para dejar fuera a quien si sabe su contrasena.
    limiter.assertIpAllowed(ip);

    let result;
    try {
      result = await logIn(identifier, password);
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        limiter.recordFailure(ip, identifier);
        limiter.assertIdentifierAllowed(identifier);
      }
      throw error;
    }
    limiter.recordSuccess(identifier);

    const { user, session } = result;
    setSessionCookie(res, session.token, session.expiresAt);
    if (user.role === "admin") await auditAdminAction(db, req, user, "admin_login", "success");

    // El token no va en el cuerpo. Vive en la cookie httpOnly y el JavaScript de
    // la pagina no tiene por que verlo nunca.
    res.json({ user, expiresAt: session.expiresAt.toISOString() });
  }),
);

authRouter.patch(
  "/auth/profile",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["username", "email", "bio"], "body");
    res.json(await updateOwnProfile(db, actor, {
      ...(body["username"] !== undefined
        ? { username: requireString(body, "username", { max: 60 }) }
        : {}),
      ...(body["email"] !== undefined
        ? { email: requireEmail(body, "email") }
        : {}),
      ...(body["bio"] !== undefined
        ? { bio: requireString(body, "bio", { min: 0, max: 1000 }) }
        : {}),
    }));
  }),
);

authRouter.patch(
  "/users/:id",
  handler(async (req, res) => {
    const actor = requireUser(req);
    assertIsAdmin(actor);
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["username", "email", "role", "password", "canSignIn", "archived", "bio"], "body");

    if (body["canSignIn"] !== undefined && typeof body["canSignIn"] !== "boolean") {
      throw new BadRequestError('"canSignIn" debe ser booleano.');
    }
    if (body["archived"] !== undefined && typeof body["archived"] !== "boolean") {
      throw new BadRequestError('"archived" debe ser booleano.');
    }

    const targetId = requireUuid(req.params.id, "id");
    const updated = await updateUser(db, actor, targetId, {
      ...(body["username"] !== undefined
        ? { username: requireString(body, "username", { max: 60 }) }
        : {}),
      ...(body["email"] !== undefined
        ? { email: requireEmail(body, "email") }
        : {}),
      ...(body["role"] !== undefined
        ? { role: requireEnum(body, "role", USER_ROLES) }
        : {}),
      ...(body["password"] !== undefined
        ? { password: requireString(body, "password", { max: 500 }) }
        : {}),
      ...(body["canSignIn"] !== undefined
        ? { canSignIn: body["canSignIn"] as boolean }
        : {}),
      ...(body["archived"] !== undefined
        ? { archived: body["archived"] as boolean }
        : {}),
      ...(body["bio"] !== undefined
        ? { bio: requireString(body, "bio", { min: 0, max: 1000 }) }
        : {}),
    });
    await auditAdminAction(db, req, actor, "update_user", "success", { type: "user", id: targetId });
    res.json(updated);
  }),
);

/**
 * Salir. Responde 204 aunque no hubiera sesion: cerrar algo que ya estaba
 * cerrado es el resultado que se pedia, no un error.
 */
authRouter.post(
  "/auth/logout",
  handler(async (req, res) => {
    const actor = req.currentUser ?? null;
    if (req.sessionToken !== undefined) await revokeSession(req.sessionToken);
    if (actor?.role === "admin") await auditAdminAction(db, req, actor, "admin_logout", "success");
    clearSessionCookie(res);
    res.status(204).end();
  }),
);

/**
 * Quien soy. `user: null` cuando no hay sesion, y 200 igualmente: el frontend
 * pregunta esto al arrancar para saber si ensena o no las acciones de edicion, y
 * "nadie" es una respuesta legitima, no un fallo.
 */
authRouter.get("/auth/me", (req, res) => {
  res.json({ user: req.currentUser ?? null });
});

authRouter.post(
  "/auth/password",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["newPassword"], "body");

    await changeOwnPassword(
      actor,
      requireString(body, "newPassword", { max: 500 }),
    );
    if (actor.role === "admin") await auditAdminAction(db, req, actor, "change_own_password", "success", { type: "user", id: actor.id });

    // El cambio cierra todas las sesiones, incluida esta. La cookie que quedara
    // en el navegador ya no vale para nada, asi que se retira aqui mismo en vez
    // de dejar al frontend creyendose dentro hasta la siguiente peticion.
    clearSessionCookie(res);
    res.status(204).end();
  }),
);

authRouter.get(
  "/users",
  handler(async (req, res) => {
    assertIsAdmin(requireUser(req));
    res.json({ items: await listUsers(db) });
  }),
);

authRouter.post(
  "/users",
  handler(async (req, res) => {
    const actor = requireUser(req);
    assertIsAdmin(actor);

    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["username", "email", "role", "password"], "body");

    const created = await createUser(db, {
      username: requireString(body, "username", { max: 60 }),
      email: requireEmail(body, "email"),
      role: body["role"] === undefined
        ? ("contributor" satisfies UserRole)
        : requireEnum(body, "role", USER_ROLES),
      password: requireString(body, "password", { max: 500 }),
    });

    await auditAdminAction(db, req, actor, "create_user", "success", { type: "user", id: created.id });

    res.status(201).json(created);
  }),
);
