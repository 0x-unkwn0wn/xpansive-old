/**
 * Usuarios y permisos.
 *
 * El MVP no tiene login: el frontend elige "actuar como" uno de los usuarios
 * sembrados y lo manda en la cabecera X-User-Id, y el backend se lo cree. Eso es
 * suficiente para probar el flujo de colaboracion, pero significa que la API NO
 * debe exponerse fuera de local: cualquiera puede declararse admin.
 */
import type { Kysely } from "kysely";
import type { Database, UserRole } from "../db/schema.js";
import { ForbiddenError } from "../lib/errors.js";

export interface CurrentUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
}

export async function listUsers(db: Kysely<Database>): Promise<CurrentUser[]> {
  return db
    .selectFrom("app_user")
    .select(["id", "username", "email", "role"])
    .orderBy("role", "asc")
    .orderBy("username", "asc")
    .execute();
}

export async function findUserById(
  db: Kysely<Database>,
  id: string,
): Promise<CurrentUser | undefined> {
  return db
    .selectFrom("app_user")
    .select(["id", "username", "email", "role"])
    .where("id", "=", id)
    .executeTakeFirst();
}

export function canReview(user: CurrentUser): boolean {
  return user.role === "reviewer" || user.role === "admin";
}

/**
 * Revisar y fusionar exigen rol de revisor. Se comprueba aparte de la regla de
 * "no te revises a ti mismo" para poder dar mensajes distintos: un contributor
 * necesita otro rol, un revisor autor necesita otra persona.
 */
export function assertCanReview(user: CurrentUser): void {
  if (!canReview(user)) {
    throw new ForbiddenError(
      `Tu rol ("${user.role}") no permite revisar ni fusionar propuestas. ` +
        `Hace falta "reviewer" o "admin".`,
      { role: user.role, required: ["reviewer", "admin"] },
    );
  }
}

/**
 * Nadie aprueba su propia propuesta, ni siquiera un admin. El principio 6 dice
 * que esto funciona como un PR: el valor de la revision es que la mire otra
 * persona, y saltarselo por comodidad vaciaria el flujo entero.
 */
export function assertNotSelfReview(user: CurrentUser, authorId: string): void {
  if (user.id === authorId) {
    throw new ForbiddenError(
      "No puedes revisar ni fusionar tu propia propuesta: la revision la hace otra persona.",
      { authorId },
    );
  }
}
