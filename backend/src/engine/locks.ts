import type { Transaction } from "kysely";
import { NotFoundError } from "../lib/errors.js";
import type { Database } from "../db/schema.js";

/**
 * Bloquea la fila del dominio hasta el final de la transaccion.
 *
 * Se toma al PRINCIPIO de cada merge, no al final. Serializa los merges de un
 * mismo dominio y deja libres los de dominios distintos, lo que da tres cosas a
 * la vez: event_seq denso sin secuencia propia, version_num sin colisiones al
 * calcularlo como head + 1, y una revalidacion que ve un grafo que nadie va a
 * mover por debajo.
 *
 * Compromiso aceptado para el MVP: los merges de un dominio no van en paralelo.
 * A la escala de este proyecto no es un cuello de botella, y si algun dia lo es,
 * el sitio donde arreglarlo es aqui.
 */
export async function lockDomain(
  trx: Transaction<Database>,
  domainId: string,
): Promise<void> {
  const locked = await trx
    .selectFrom("domain")
    .select("id")
    .where("id", "=", domainId)
    .forUpdate()
    .executeTakeFirst();

  if (locked === undefined) {
    throw new NotFoundError(`No existe el dominio ${domainId}.`);
  }
}
