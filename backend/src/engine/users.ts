/**
 * Usuarios y permisos.
 *
 * Quien edita tiene cuenta y entra con contrasena (engine/auth.ts); el servidor
 * le abre una sesion y la identidad viaja en una cookie httpOnly. Leer no
 * necesita nada: el grafo publicado, su historia y las propuestas son publicos.
 *
 * Las cuentas NO se registran solas. Las crea un admin, que es lo coherente con
 * un grafo curado: el flujo de revision supone que detras de cada propuesta hay
 * alguien conocido.
 */
import type { Kysely } from "kysely";
import type { Database, UserRole } from "../db/schema.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../lib/errors.js";
import { assertPasswordAcceptable, hashPassword } from "./passwords.js";
import { revokeUserSessions } from "./sessions.js";

export interface CurrentUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  bio: string;
}

/** Lo que se cuenta de una cuenta hacia fuera. `canSignIn` no expone el hash. */
export interface UserAccount extends CurrentUser {
  canSignIn: boolean;
}

export const USER_ROLES = ["contributor", "reviewer", "admin"] as const satisfies
  readonly UserRole[];

export async function listUsers(db: Kysely<Database>): Promise<UserAccount[]> {
  const rows = await db
    .selectFrom("app_user")
    .select(["id", "username", "email", "role", "bio", "password_hash"])
    .orderBy("role", "asc")
    .orderBy("username", "asc")
    .execute();

  return rows.map(({ password_hash, ...user }) => ({
    ...user,
    canSignIn: password_hash !== null,
  }));
}

export interface NewUser {
  username: string;
  email: string;
  role: UserRole;
  password: string;
}

/**
 * Crea una cuenta con su contrasena inicial. La unicidad de `username` y `email`
 * la garantizan los indices de la tabla, y `translateDatabaseError` ya traduce
 * esas dos colisiones a un 409 legible: comprobarlo antes aqui seria una carrera
 * con final peor.
 */
export async function createUser(
  db: Kysely<Database>,
  input: NewUser,
): Promise<UserAccount> {
  assertPasswordAcceptable(input.password);

  const created = await db
    .insertInto("app_user")
    .values({
      username: input.username,
      email: input.email,
      role: input.role,
      password_hash: await hashPassword(input.password),
      password_updated_at: new Date(),
    })
    .returning(["id", "username", "email", "role", "bio"])
    .executeTakeFirstOrThrow();

  return { ...created, canSignIn: true };
}

export interface UserAccountPatch {
  username?: string;
  email?: string;
  role?: UserRole;
  password?: string;
  canSignIn?: boolean;
  bio?: string;
}

/**
 * Edita una cuenta y corta sus sesiones cuando cambian sus credenciales o
 * permisos. La ultima cuenta administradora activa no se puede degradar ni
 * desactivar: sin ella no habria forma de recuperar la administracion.
 */
export async function updateUser(
  db: Kysely<Database>,
  id: string,
  patch: UserAccountPatch,
): Promise<UserAccount> {
  const existing = await db
    .selectFrom("app_user")
    .select(["id", "username", "email", "role", "bio", "password_hash"])
    .where("id", "=", id)
    .executeTakeFirst();

  if (existing === undefined) throw new NotFoundError(`No existe la cuenta "${id}".`);
  if (Object.keys(patch).length === 0) {
    throw new ConflictError("La edicion no contiene ningun cambio.");
  }
  if (patch.canSignIn === true && existing.password_hash === null && patch.password === undefined) {
    throw new ConflictError("Para activar la cuenta hay que asignarle una contrasena.");
  }

  const removesAdminAccess =
    existing.role === "admin" &&
    ((patch.role !== undefined && patch.role !== "admin") || patch.canSignIn === false);
  if (removesAdminAccess) {
    const otherAdmins = await db
      .selectFrom("app_user")
      .select(({ fn }) => fn.countAll<number>().as("count"))
      .where("role", "=", "admin")
      .where("password_hash", "is not", null)
      .where("id", "!=", id)
      .executeTakeFirstOrThrow();
    if (Number(otherAdmins.count) === 0) {
      throw new ConflictError(
        "No se puede quitar el acceso a la ultima cuenta administradora.",
      );
    }
  }

  let passwordHash: string | null | undefined;
  if (patch.password !== undefined) {
    assertPasswordAcceptable(patch.password);
    passwordHash = await hashPassword(patch.password);
  } else if (patch.canSignIn === false) {
    passwordHash = null;
  }

  const updated = await db
    .updateTable("app_user")
    .set({
      ...(patch.username !== undefined ? { username: patch.username } : {}),
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.role !== undefined ? { role: patch.role } : {}),
      ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
      ...(passwordHash !== undefined
        ? { password_hash: passwordHash, password_updated_at: new Date() }
        : {}),
    })
    .where("id", "=", id)
    .returning(["id", "username", "email", "role", "bio", "password_hash"])
    .executeTakeFirstOrThrow();

  if (patch.role !== undefined || passwordHash !== undefined) {
    await revokeUserSessions(id, db);
  }

  const { password_hash, ...user } = updated;
  return { ...user, canSignIn: password_hash !== null };
}

/** El propietario puede editar identidad publica, nunca permisos ni acceso. */
export async function updateOwnProfile(
  db: Kysely<Database>,
  actor: CurrentUser,
  patch: { username?: string; email?: string; bio?: string },
): Promise<CurrentUser> {
  if (Object.keys(patch).length === 0) {
    throw new ConflictError("El perfil no contiene ningun cambio.");
  }
  return db
    .updateTable("app_user")
    .set(patch)
    .where("id", "=", actor.id)
    .returning(["id", "username", "email", "role", "bio"])
    .executeTakeFirstOrThrow();
}

export function canReview(user: CurrentUser): boolean {
  return user.role === "reviewer" || user.role === "admin";
}

/** Crear cuentas y ver el listado de quien las tiene: solo admin. */
export function assertIsAdmin(user: CurrentUser): void {
  if (user.role !== "admin") {
    throw new ForbiddenError(
      `Tu rol ("${user.role}") no permite administrar cuentas. Hace falta "admin".`,
      { role: user.role, required: ["admin"] },
    );
  }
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
