/**
 * Log de eventos del grafo. Cada merge de una propuesta anade exactamente una
 * fila por entidad afectada, formando la historia reproducible del dominio.
 *
 * Capa de motor: no sabe nada de informatica ni de ningun dominio concreto.
 */
import { sql, type Transaction } from "kysely";
import type { Database, EntityType } from "../db/schema.js";
import { NotFoundError } from "../lib/errors.js";

export interface GraphEventInput {
  domainId: string;
  proposalId: string;
  entityType: EntityType;
  entityId: string;
  /** null cuando el evento crea la entidad. */
  fromVersionId: string | null;
  toVersionId: string;
}

/**
 * Siguiente event_seq del dominio.
 *
 * graph_event.event_seq no tiene secuencia propia porque debe ser densa y
 * ordenada *por dominio*, no global. Para que dos merges concurrentes no
 * calculen el mismo numero y choquen contra UNIQUE (domain_id, event_seq),
 * bloqueamos la fila del dominio: serializa los merges de un mismo dominio y
 * deja libres los de dominios distintos.
 *
 * Debe llamarse dentro de una transaccion (el lock se libera al terminarla).
 */
export async function nextEventSeq(
  trx: Transaction<Database>,
  domainId: string,
): Promise<number> {
  const domain = await trx
    .selectFrom("domain")
    .select("id")
    .where("id", "=", domainId)
    .forUpdate()
    .executeTakeFirst();

  // AppError y no Error a secas: esto corre dentro del merge, y un Error crudo
  // saldria por la API como un 500 sin explicacion.
  if (domain === undefined) {
    throw new NotFoundError(`Dominio inexistente: ${domainId}`);
  }

  const { next } = await trx
    .selectFrom("graph_event")
    .select(sql<number>`coalesce(max(event_seq), 0) + 1`.as("next"))
    .where("domain_id", "=", domainId)
    .executeTakeFirstOrThrow();

  return next;
}

/** Anade un evento al log del dominio y devuelve su event_seq. */
export async function appendGraphEvent(
  trx: Transaction<Database>,
  input: GraphEventInput,
): Promise<number> {
  const eventSeq = await nextEventSeq(trx, input.domainId);

  await trx
    .insertInto("graph_event")
    .values({
      domain_id: input.domainId,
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
