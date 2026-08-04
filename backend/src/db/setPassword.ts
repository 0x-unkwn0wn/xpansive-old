/**
 * Fija la contrasena de una cuenta desde la linea de comandos.
 *
 *   npm run set-password -- ana una-contrasena-larga
 *
 * Existe por dos motivos, y los dos son reales:
 *
 * 1. **Arranque.** Una base creada antes de `0003_auth.sql` tiene cuentas sin
 *    `password_hash`, y ninguna puede entrar. Como crear cuentas exige ser un
 *    admin con sesion, sin esto no habria forma de entrar por primera vez sin
 *    borrar la base.
 * 2. **Contrasena olvidada.** No hay recuperacion por email, asi que hoy la
 *    resetea quien administra la maquina.
 *
 * Cierra las sesiones abiertas de esa cuenta, por lo mismo que el cambio de
 * contrasena normal: si se cambia porque alguien mas la sabia, dejar vivas sus
 * sesiones vaciaria el gesto.
 */
import { closeDb, db } from "./client.js";
import { assertPasswordAcceptable, hashPassword } from "../engine/passwords.js";
import { revokeUserSessions } from "../engine/sessions.js";
import { isEntrypoint } from "../lib/entrypoint.js";

export async function setPassword(
  username: string,
  password: string,
): Promise<{ id: string; username: string; role: string }> {
  assertPasswordAcceptable(password);

  // Por nombre o por email, igual que el login: es lo que la persona recuerda.
  const user = await db
    .selectFrom("app_user")
    .select(["id", "username", "role"])
    .where((eb) =>
      eb.or([eb("username", "=", username), eb("email", "=", username)]),
    )
    .executeTakeFirst();

  if (user === undefined) {
    throw new Error(`No hay ninguna cuenta que se llame "${username}".`);
  }

  await db
    .updateTable("app_user")
    .set({ password_hash: await hashPassword(password), password_updated_at: new Date() })
    .where("id", "=", user.id)
    .execute();

  await revokeUserSessions(user.id);

  return user;
}

if (isEntrypoint(import.meta.url)) {
  const [username, password] = process.argv.slice(2);

  if (username === undefined || password === undefined) {
    console.error("Uso: npm run set-password -- <usuario|email> <contrasena>");
    process.exitCode = 1;
  } else {
    try {
      const user = await setPassword(username, password);
      console.log(`Contrasena fijada para ${user.username} (${user.role}).`);
      console.log("Sus sesiones abiertas se han cerrado.");
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    } finally {
      await closeDb();
    }
  }
}
