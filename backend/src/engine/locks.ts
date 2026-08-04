import { sql, type Transaction } from "kysely";
import type { Database } from "../db/schema.js";

/**
 * Identificador del lock global del grafo: "PHKG" en ASCII. Es arbitrario pero
 * tiene que ser estable — dos procesos con constantes distintas no se verian —
 * y los advisory locks comparten espacio de nombres en toda la base de datos,
 * asi que conviene que sea reconocible.
 */
const GRAPH_LOCK_KEY = 0x50484b47;

/**
 * Serializa los merges. Se toma al PRINCIPIO de cada merge, no al final.
 *
 * Antes esto bloqueaba la fila del dominio afectado (`SELECT ... FOR UPDATE`
 * sobre `domain`), lo que serializaba los merges de un dominio y dejaba libres
 * los de dominios distintos. Con la 0014 esa division desaparece: un concepto no
 * tiene dominio, asi que no hay fila que bloquear ni particion natural del
 * grafo. El lock pasa a ser uno solo para todo.
 *
 * Sigue dando las tres cosas de siempre, ahora en un unico ambito:
 *  - `graph_event.event_seq` denso sin secuencia propia,
 *  - `version_num` sin colisiones al calcularlo como head + 1,
 *  - una revalidacion que ve un grafo que nadie va a mover por debajo.
 *
 * Se usa un advisory lock y no una fila centinela porque no hay ninguna tabla
 * cuya fila signifique "el grafo": inventarse una solo para bloquearla seria
 * modelar un candado como si fuera un dato. `pg_advisory_xact_lock` se libera
 * solo al terminar la transaccion, igual que hacia el `FOR UPDATE`.
 *
 * Compromiso aceptado, y ahora mas caro que antes: los merges no van en
 * paralelo. Con dominios se perdia solo dentro de cada uno; ahora se pierde
 * entre todos. A la escala de este proyecto no es un cuello de botella —un merge
 * son unos milisegundos y no hay concurrencia real— y si algun dia lo es, el
 * sitio donde arreglarlo es este fichero: la salida seria particionar por
 * componente conexa del grafo, no volver a atar el concepto a un dominio.
 *
 * Debe llamarse dentro de una transaccion.
 */
export async function lockGraph(trx: Transaction<Database>): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(${GRAPH_LOCK_KEY})`.execute(trx);
}
