/**
 * Sesiones: el estado que sostiene "quien eres" entre peticiones.
 *
 * Una sesion es una fila en `user_session` y un token opaco de 256 bits que solo
 * conoce el navegador. La alternativa habitual (un JWT firmado) no guarda estado,
 * pero tampoco se puede revocar: cerrar sesion o cambiar la contrasena no
 * apagaria un token ya emitido hasta que caduque solo. Aqui cerrar sesion borra
 * la fila y el token deja de valer en la siguiente peticion, que es lo que
 * cualquiera espera al pulsar "Salir".
 *
 * De la fila se guarda el HASH del token. Quien lea un volcado de la base no se
 * lleva sesiones vivas.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Kysely } from "kysely";
import { db as defaultDb } from "../db/client.js";
import type { Database } from "../db/schema.js";
import type { CurrentUser } from "./users.js";

/**
 * Duracion de una sesion. Una semana: esto no guarda dinero ni datos personales,
 * y el coste de reautenticar a diario a quien viene a mantener un grafo de
 * conocimiento es que acabe escribiendo menos.
 */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Cada peticion podria refrescar la caducidad, pero eso seria un UPDATE por
 * peticion para mover un reloj unos segundos. Se refresca como mucho una vez
 * cada quince minutos: la sesion sigue siendo deslizante y la escritura pasa a
 * ser anecdotica.
 */
const TOUCH_INTERVAL_MS = 15 * 60 * 1000;

export interface IssuedSession {
  /** El token en claro. Es la UNICA vez que existe fuera del navegador. */
  token: string;
  expiresAt: Date;
}

/** SHA-256 basta: el token es aleatorio, no una contrasena. Ver 0003_auth.sql. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64");
}

export async function createSession(
  userId: string,
  db: Kysely<Database> = defaultDb,
): Promise<IssuedSession> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db
    .insertInto("user_session")
    .values({ user_id: userId, token_hash: hashToken(token), expires_at: expiresAt })
    .execute();

  return { token, expiresAt };
}

/**
 * Resuelve el usuario de un token, o undefined si no hay sesion viva.
 *
 * Comprueba la caducidad en el WHERE y no en JavaScript: entre leer la fila y
 * mirar el reloj del proceso hay una ventana, y el reloj que importa es el de la
 * base, que es donde se escribio.
 */
export async function resolveSession(
  token: string,
  db: Kysely<Database> = defaultDb,
): Promise<CurrentUser | undefined> {
  const row = await db
    .selectFrom("user_session as s")
    .innerJoin("app_user as u", "u.id", "s.user_id")
    .select([
      "s.id as sessionId",
      "s.last_seen_at as lastSeenAt",
      "u.id",
      "u.username",
      "u.email",
      "u.role",
      "u.bio",
    ])
    .where("s.token_hash", "=", hashToken(token))
    .where("s.expires_at", ">", new Date())
    .where("u.archived_at", "is", null)
    .executeTakeFirst();

  if (row === undefined) return undefined;

  if (Date.now() - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    await db
      .updateTable("user_session")
      .set({
        last_seen_at: new Date(),
        expires_at: new Date(Date.now() + SESSION_TTL_MS),
      })
      .where("id", "=", row.sessionId)
      .execute();
  }

  const { id, username, email, role, bio } = row;
  return { id, username, email, role, bio };
}

/** Cierra una sesion concreta. Idempotente: un token ya muerto no es un error. */
export async function revokeSession(
  token: string,
  db: Kysely<Database> = defaultDb,
): Promise<void> {
  await db
    .deleteFrom("user_session")
    .where("token_hash", "=", hashToken(token))
    .execute();
}

/**
 * Cierra TODAS las sesiones de una cuenta. Es lo que hace un cambio de
 * contrasena: si se cambia porque alguien mas la sabia, dejar vivas las sesiones
 * que abrio con la anterior vaciaria el gesto.
 */
export async function revokeUserSessions(
  userId: string,
  db: Kysely<Database> = defaultDb,
): Promise<void> {
  await db.deleteFrom("user_session").where("user_id", "=", userId).execute();
}

/**
 * Borra las caducadas. No hay job que lo llame: lo hace el propio login, que es
 * la operacion menos frecuente y la unica que ya paga un scrypt, asi que una
 * consulta mas no se nota. Sin esto la tabla solo crece.
 */
export async function purgeExpiredSessions(
  db: Kysely<Database> = defaultDb,
): Promise<void> {
  await db.deleteFrom("user_session").where("expires_at", "<=", new Date()).execute();
}
