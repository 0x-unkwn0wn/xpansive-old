/**
 * Transicion de versiones: como se sustituye la version vigente de una entidad.
 *
 * Semantica de estados (igual para conceptos, relaciones y rutas):
 *
 *   draft       borrador, nunca publicado
 *   in_review   en revision
 *   published   version VIGENTE, la que apunta *_head
 *   superseded  fue publicada y una version posterior la sustituyo
 *   deprecated  la entidad ya no esta vigente conceptualmente
 *   rejected    version que nunca se acepto
 *
 * `published` significa "vigente", no "lo estuvo alguna vez". Esa es la razon de
 * que `superseded` exista: mientras las versiones superadas seguian marcadas
 * como publicadas, los indices unicos parciales reservaban su hueco para
 * siempre, y no se podia anadir una fuente a una relacion ni reclasificarla de
 * vuelta a un tipo ya usado.
 *
 * La inmutabilidad es de CONTENIDO: el nombre, el cuerpo o los extremos de una
 * version nunca cambian. El estado editorial si evoluciona, y graph_event
 * conserva la auditoria de cada paso.
 *
 * Orden obligatorio en cada merge que sustituye una version:
 *   1. bloquear el head de la entidad
 *   2. pasar la version vigente de `published` a `superseded`
 *   3. insertar la version nueva como `published` (o `deprecated`)
 *   4. mover el head
 *   5. anotar el graph_event
 *
 * El paso 2 va antes del 3 a proposito: los indices
 * uniq_published_*_version solo admiten una version publicada por entidad, asi
 * que invertir el orden lo para la base de datos en vez de dejar dos vigentes.
 */
import type { Transaction } from "kysely";
import type { Database } from "../db/schema.js";
import { ConflictError } from "../lib/errors.js";

export type VersionedEntity = "concept" | "relation";

/**
 * Bloquea la fila del head hasta el final de la transaccion.
 *
 * El bloqueo del dominio que toma el merge ya serializa los cambios de un mismo
 * dominio, asi que esto es redundante hoy. Se hace igual porque es el bloqueo
 * *correcto* para esta operacion: si algun dia se afina el del dominio para
 * permitir merges concurrentes sobre entidades distintas, este seguira siendo el
 * que evita dos versiones vigentes de la misma entidad.
 */
export async function lockHead(
  trx: Transaction<Database>,
  entity: VersionedEntity,
  entityId: string,
): Promise<void> {
  const locked =
    entity === "concept"
      ? await trx
          .selectFrom("concept_head")
          .select("concept_id")
          .where("concept_id", "=", entityId)
          .forUpdate()
          .executeTakeFirst()
      : await trx
          .selectFrom("relation_head")
          .select("relation_id")
          .where("relation_id", "=", entityId)
          .forUpdate()
          .executeTakeFirst();

  if (locked === undefined) {
    throw new ConflictError(
      `La entidad no tiene version vigente y no se puede sustituir.`,
      { entity, entityId },
    );
  }
}

/**
 * Pasa una version de `published` a `superseded`.
 *
 * Se filtra por status para que la operacion sea idempotente y no pueda
 * "resucitar" una version deprecada convirtiendola en superada. Si la version no
 * estaba publicada, no hay nada que superar y se sale sin tocar nada.
 */
export async function supersedeVersion(
  trx: Transaction<Database>,
  entity: VersionedEntity,
  versionId: string,
): Promise<void> {
  if (entity === "concept") {
    await trx
      .updateTable("concept_version")
      .set({ status: "superseded" })
      .where("id", "=", versionId)
      .where("status", "=", "published")
      .execute();
    return;
  }

  await trx
    .updateTable("relation_version")
    .set({ status: "superseded" })
    .where("id", "=", versionId)
    .where("status", "=", "published")
    .execute();
}

/** Apunta el head a la version nueva. */
export async function moveHead(
  trx: Transaction<Database>,
  entity: VersionedEntity,
  entityId: string,
  versionId: string,
): Promise<void> {
  if (entity === "concept") {
    await trx
      .updateTable("concept_head")
      .set({ current_version_id: versionId })
      .where("concept_id", "=", entityId)
      .execute();
    return;
  }

  await trx
    .updateTable("relation_head")
    .set({ current_version_id: versionId })
    .where("relation_id", "=", entityId)
    .execute();
}
