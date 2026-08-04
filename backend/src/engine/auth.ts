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

  const row = await db
    .selectFrom("app_user")
    .select(["id", "username", "email", "role", "bio", "password_hash"])
    .where((eb) =>
      eb.or([
        eb(eb.fn("lower", ["username"]), "=", needle),
        eb(eb.fn("lower", ["email"]), "=", needle),
      ]),
    )
    .executeTakeFirst();

  const matches = await verifyPassword(
    password,
    row?.password_hash ?? (await decoyHash()),
  );
  if (row === undefined || !matches) {
    throw new UnauthorizedError(LOGIN_FAILED);
  }

  // Aprovechamos la operacion menos frecuente para barrer lo caducado.
  await purgeExpiredSessions(db);

  const { id, username, email, role, bio } = row;
  return { user: { id, username, email, role, bio }, session: await createSession(id, db) };
}

/**
 * Cambio de contrasena por su propio dueno. Exige la actual: una sesion robada no
 * debe poder quedarse con la cuenta, y sin este paso bastaria con estar dentro.
 *
 * Al terminar cierra TODAS las sesiones, incluida la que hizo el cambio. Si la
 * contrasena se cambia porque alguien mas la sabia, dejar vivas sus sesiones
 * vaciaria el gesto; que quien lo hace tenga que volver a entrar es el precio.
 */
export async function changeOwnPassword(
  user: CurrentUser,
  currentPassword: string,
  newPassword: string,
  db: Kysely<Database> = defaultDb,
): Promise<void> {
  const row = await db
    .selectFrom("app_user")
    .select("password_hash")
    .where("id", "=", user.id)
    .executeTakeFirst();

  if (row === undefined || !(await verifyPassword(currentPassword, row.password_hash))) {
    throw new UnauthorizedError("La contrasena actual no es correcta.");
  }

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
