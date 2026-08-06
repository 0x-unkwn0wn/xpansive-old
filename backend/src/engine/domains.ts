/**
 * Alta de dominios.
 *
 * **Que es un dominio desde la 0014.** Ya no contiene conocimiento: contiene
 * RUTAS. Los conceptos se comparten dentro de un espacio y un dominio llega a ellos a traves de las
 * rutas que los estudian, asi que "Ciberseguridad" no es una caja con conceptos
 * dentro sino un area editorial que organiza recorridos sobre el catalogo comun.
 * Por eso `learning_path.domain_id` sobrevivio a la migracion y
 * `concept.domain_id` no.
 *
 * Se crea por administracion y no por propuesta porque no afirma nada sobre el
 * mundo: es el continente. Mismo caso que las cuentas.
 *
 * **Un dominio no se borra ni se renombra.** Su `code` sigue siendo la primera
 * mitad de la URL de sus rutas (`#/cs/rutas/fundamentos-redes`). Lo que ya no
 * arrastra al borrarse son conceptos — borrar un dominio no puede llevarse por
 * delante conocimiento que nunca fue suyo.
 *
 * Capa de motor: no sabe que es "informatica" ni "ciberseguridad".
 */
import type { Kysely } from "kysely";
import { ConflictError, NotFoundError } from "../lib/errors.js";
import type { Database } from "../db/schema.js";
import { DEFAULT_KNOWLEDGE_SPACE, getKnowledgeSpaceByCode } from "./knowledgeSpaces.js";

export interface DomainRef {
  id: string;
  code: string;
  name: string;
  description: string;
  knowledgeSpace: { code: string; name: string };
}

/**
 * Resuelve un dominio por su codigo. Vivia en `concepts.ts` cuando un dominio
 * era el contenedor de los conceptos; desde la 0014 no lo es, asi que su sitio
 * es aqui, junto al resto de lo que sabe de dominios.
 */
export async function getDomainByCode(
  db: Kysely<Database>,
  code: string,
): Promise<DomainRef> {
  const domain = await db
    .selectFrom("domain as d")
    .innerJoin("knowledge_space as ks", "ks.id", "d.knowledge_space_id")
    .select(["d.id as id", "d.code as code", "d.name as name", "d.description as description", "ks.code as spaceCode", "ks.name as spaceName"])
    .where("d.code", "=", code)
    .executeTakeFirst();

  if (domain === undefined) {
    throw new NotFoundError(`No existe el dominio "${code}".`);
  }
  return { id: domain.id, code: domain.code, name: domain.name, description: domain.description, knowledgeSpace: { code: domain.spaceCode, name: domain.spaceName } };
}

export interface CreateDomainInput {
  code: string;
  name: string;
  description?: string;
  knowledgeSpace?: string;
}

/**
 * Codigos que la interfaz usa como secciones de primer nivel.
 *
 * Es una deuda que abrio la 0014: al subir el catalogo, el mapa y las propuestas
 * a la raiz (`#/conceptos`, `#/mapa`...), esos segmentos dejaron de estar libres
 * para los dominios, cuyas rutas viven en `#/<code>/rutas`. Un dominio llamado
 * "mapa" seria inalcanzable.
 *
 * Se comprueba aqui y no en el DDL porque es una restriccion de la interfaz, no
 * del modelo: otro cliente con otro esquema de URLs no la necesitaria. Si el
 * router cambia, esta lista cambia con el.
 */
const RESERVED_DOMAIN_CODES = new Set([
  "conceptos",
  "mapa",
  "propuestas",
  "relaciones",
  "admin",
  "perfil",
  "rutas",
]);

/**
 * Crea un dominio sin rutas.
 *
 * **Nace utilizable de inmediato**, que es lo que cambio con la 0014: sus rutas
 * pueden apoyarse desde el primer dia en cualquier concepto ya publicado, y en
 * el vocabulario completo de tipos y clasificaciones, porque nada de eso
 * pertenece a nadie. Antes un dominio nuevo nacia incompleto —sin clasificaciones
 * propias no podia publicar— y habia que declararselas antes de que sirviera de
 * algo. Esa fontaneria desaparecio con el motivo que la exigia.
 */
export async function createDomain(
  db: Kysely<Database>,
  input: CreateDomainInput,
): Promise<DomainRef> {
  const space = await getKnowledgeSpaceByCode(db, input.knowledgeSpace ?? DEFAULT_KNOWLEDGE_SPACE);
  if (RESERVED_DOMAIN_CODES.has(input.code)) {
    throw new ConflictError(
      `"${input.code}" es una seccion de la interfaz (#/${input.code}), asi que un ` +
        `dominio con ese codigo tendria sus rutas en una URL inalcanzable.`,
      { code: input.code },
    );
  }

  const existing = await db
    .selectFrom("domain")
    .select(["id", "code", "name", "description"])
    .where("code", "=", input.code)
    .executeTakeFirst();

  if (existing !== undefined) {
    throw new ConflictError(
      `Ya existe un dominio con el codigo "${input.code}" ("${existing.name}").`,
      { code: input.code, domainId: existing.id },
    );
  }

  return db
    .insertInto("domain")
    .values({ code: input.code, name: input.name, description: input.description ?? "", knowledge_space_id: space.id })
    .returning(["id", "code", "name", "description"])
    .executeTakeFirstOrThrow()
    .then((created) => ({ ...created, knowledgeSpace: { code: space.code, name: space.name } }));
}

export async function updateDomainDescription(
  db: Kysely<Database>,
  code: string,
  description: string,
): Promise<DomainRef> {
  const updated = await db
    .updateTable("domain")
    .set({ description })
    .where("code", "=", code)
    .returning(["id", "code", "name", "description"])
    .executeTakeFirst();

  if (updated === undefined) {
    throw new NotFoundError(`No existe el dominio "${code}".`);
  }
  const space = await db.selectFrom("knowledge_space as ks").innerJoin("domain as d", "d.knowledge_space_id", "ks.id")
    .select(["ks.code", "ks.name"]).where("d.id", "=", updated.id).executeTakeFirstOrThrow();
  return { ...updated, knowledgeSpace: space };
}
