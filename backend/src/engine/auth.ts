/**
 * Entrar, salir y cambiar la contrasena.
 *
 * Leer el grafo no pasa por aqui: es publico y anonimo. Esto es lo que hace
 * falta para ESCRIBIR — proponer, revisar y fusionar — que es donde el principio
 * 6 necesita saber de quien es cada cambio.
 */
import { randomBytes } from "node:crypto";
import type { Kysely } from "kysely";
import { db as defaultDb } from "../db/client.js";
import type { Database } from "../db/schema.js";
import { UnauthorizedError } from "../lib/errors.js";
import {
  assertPasswordAcceptable,
  hashPassword,
  verifyPassword,
} from "./passwords.js";
import {
  createSession,
  purgeExpiredSessions,
  revokeUserSessions,
  type IssuedSession,
} from "./sessions.js";
import type { CurrentUser } from "./users.js";

export interface LoginResult {
  user: CurrentUser;
  session: IssuedSession;
}

/**
 * Hash de una contrasena aleatoria que nadie conoce, contra el que se verifica
 * cuando la cuenta no existe. Asi un usuario desconocido cuesta el mismo scrypt
 * que uno real y el tiempo de respuesta no delata que cuentas existen.
 *
 * Se calcula una vez y perezosamente: escribirlo como constante literal se
 * arriesga a que un caracter mal copiado lo vuelva ilegible, y entonces
 * `verifyPassword` cortaria antes de derivar nada — que es justo la senal
 * temporal que se queria borrar.
 */
let dummyHash: Promise<string> | null = null;

function decoyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(24).toString("base64"));
  return dummyHash;
}

/**
 * El mismo texto para "no existe esa cuenta", "no tiene contrasena configurada"
 * y "la contrasena no es esa". Detallar cual de las tres es convierte el login en
 * un buscador de cuentas validas.
 */
const LOGIN_FAILED = "Usuario o contrasena incorrectos.";

/**
 * `identifier` acepta el nombre de usuario o el email: es lo que la gente
 * recuerda, y ambos son unicos en `app_user`.
 */
export async function logIn(
  identifier: string,
  password: string,
  db: Kysely<Database> = defaultDb,
): Promise<LoginResult> {
  const needle = identifier.trim().toLowerCase();

  /**
   * Una sola fila, y siempre la misma.
   *
   * La unicidad sobre `lower(...)` de la 0027 y el CHECK de forma del email ya
   * hacen imposible que esta consulta case con dos cuentas. El orden explicito
   * es la red por debajo: sin el, `executeTakeFirst` se quedaba con la fila que
   * Postgres devolviera primero — orden fisico, no determinista — y una consulta
   * que puede devolver dos filas no debe resolverse por ahi. El username gana al
   * email porque es el identificador propio de la cuenta.
   */
  const row = await db
    .selectFrom("app_user")
    .select(["id", "username", "email", "role", "bio", "password_hash", "archived_at"])
    .where((eb) =>
      eb.or([
        eb(eb.fn("lower", ["username"]), "=", needle),
        eb(eb.fn("lower", ["email"]), "=", needle),
      ]),
    )
    .orderBy(
      (eb) =>
        eb
          .case()
          .when(eb.fn("lower", ["username"]), "=", needle)
          .then(0)
          .else(1)
          .end(),
      "asc",
    )
    .orderBy("created_at", "asc")
    .limit(1)
    .executeTakeFirst();

  const matches = await verifyPassword(
    password,
    row?.password_hash ?? (await decoyHash()),
  );
  if (row === undefined || row.archived_at !== null || !matches) {
    throw new UnauthorizedError(LOGIN_FAILED);
  }

  // Aprovechamos la operacion menos frecuente para barrer lo caducado.
  await purgeExpiredSessions(db);

  const { id, username, email, role, bio } = row;
  return { user: { id, username, email, role, bio }, session: await createSession(id, db) };
}

/** Cambio autorizado por la sesion vigente; al terminar cierra TODAS las sesiones. */
export async function changeOwnPassword(
  user: CurrentUser,
  newPassword: string,
  db: Kysely<Database> = defaultDb,
): Promise<void> {
  assertPasswordAcceptable(newPassword);

  const passwordHash = await hashPassword(newPassword);
  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("app_user")
      .set({ password_hash: passwordHash, password_updated_at: new Date() })
      .where("id", "=", user.id)
      .execute();

    await revokeUserSessions(user.id, trx);
  });
}
