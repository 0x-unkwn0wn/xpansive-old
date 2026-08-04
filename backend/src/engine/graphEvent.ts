/**
 * Log de eventos del grafo. Cada merge de una propuesta anade exactamente una
 * fila, formando la historia reproducible del conocimiento publicado.
 *
 * Capa de motor: no sabe nada de informatica ni de ningun dominio concreto.
 *
 * Hasta la 0013 el log estaba particionado por dominio y `event_seq` era denso
 * *dentro* de cada uno; una arista que cruzaba dejaba una fila en cada dominio
 * para que ambos pudieran reconstruirse por separado. Con conceptos globales no
 * hay grafos separados que reconstruir: hay uno, y su historia es una sola
 * secuencia. De ahi que `appendGraphEvents` (el reparto por dominios) ya no
 * exista y quede solo `appendGraphEvent`.
 */
import { sql, type Transaction } from "kysely";
import type { Database, EntityType } from "../db/schema.js";

export interface GraphEventInput {
  proposalId: string;
  entityType: EntityType;
  entityId: string;
  /** null cuando el evento crea la entidad. */
  fromVersionId: string | null;
  toVersionId: string;
}

/**
 * Siguiente event_seq.
 *
 * No hay secuencia de Postgres detras porque debe ser densa: un `SEQUENCE` deja
 * huecos en cuanto una transaccion aborta, y el log promete poder recorrerse sin
 * saltos. Para que dos merges concurrentes no calculen el mismo numero, el merge
 * toma antes el lock global (`lockGraph`), que los serializa.
 *
 * Debe llamarse dentro de una transaccion que ya tenga ese lock.
 */
export async function nextEventSeq(trx: Transaction<Database>): Promise<number> {
  const { next } = await trx
    .selectFrom("graph_event")
    .select(sql<number>`coalesce(max(event_seq), 0) + 1`.as("next"))
    .executeTakeFirstOrThrow();

  return next;
}

/** Anade un evento al log y devuelve su event_seq. */
export async function appendGraphEvent(
  trx: Transaction<Database>,
  input: GraphEventInput,
): Promise<number> {
  const eventSeq = await nextEventSeq(trx);

  await trx
    .insertInto("graph_event")
    .values({
      event_seq: eventSeq,
      proposal_id: input.proposalId,
      entity_type: input.entityType,
      entity_id: input.entityId,
      from_version_id: input.fromVersionId,
      to_version_id: input.toVersionId,
    })
    .execute();

  return eventSeq;
}
