/**
 * Contexto semantico de lo que se va a traducir.
 *
 * Este fichero es la respuesta a la causa raiz: antes se mandaba un campo
 * aislado y el traductor tenia que adivinar si «paquete» era `packet` o
 * `package`. Aqui se reune lo justo para desambiguar y NADA MAS — nombres y
 * tipos de relacion, nunca fichas completas de veinte conceptos vecinos.
 *
 * Un concepto no pertenece a ningun dominio desde la 0014, asi que su area y su
 * espacio se deducen de las RUTAS que lo estudian, que es la misma respuesta que
 * da `usedIn` en su ficha. Puede haber varias, y eso es informacion util: un
 * concepto que estudian redes y seguridad se traduce distinto que uno que solo
 * estudia bases de datos.
 */
import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { TranslationContext } from "./prompt.js";

/** Vecinos que se mandan como contexto. Mas alla de esto no aporta y cuesta. */
const MAX_RELATED = 8;

export interface EntityScope {
  spaceId?: string | undefined;
  domainIds: string[];
}

export interface ConceptContext {
  context: TranslationContext;
  scope: EntityScope;
}

/**
 * Areas y espacio a los que "pertenece" un concepto, via las rutas que lo usan.
 * Un unico EXISTS-equivalente agrupado: un concepto usado por tres rutas del
 * mismo dominio tiene que salir una vez, no tres.
 */
async function conceptScope(db: Kysely<Database>, conceptId: string): Promise<{
  spaceId: string | undefined;
  spaceName: string | undefined;
  domainIds: string[];
  domainNames: string[];
}> {
  const rows = await db
    .selectFrom("learning_path_block_concept as use")
    .innerJoin("learning_path_block as block", "block.id", "use.learning_path_block_id")
    .innerJoin("learning_path_version as version", "version.id", "block.path_version_id")
    .innerJoin("learning_path_head as head", "head.current_version_id", "version.id")
    .innerJoin("learning_path as path", "path.id", "head.path_id")
    .innerJoin("domain as domain", "domain.id", "path.domain_id")
    .innerJoin("knowledge_space as space", "space.id", "domain.knowledge_space_id")
    .select([
      "domain.id as domainId",
      "domain.name as domainName",
      "space.id as spaceId",
      "space.name as spaceName",
    ])
    .distinct()
    .where("use.concept_id", "=", conceptId)
    .execute();

  const domainIds = [...new Set(rows.map((row) => row.domainId))];
  const domainNames = [...new Set(rows.map((row) => row.domainName))];
  return {
    spaceId: rows[0]?.spaceId,
    spaceName: rows[0]?.spaceName,
    domainIds,
    domainNames,
  };
}

/**
 * Vecinos publicados del concepto, con el codigo del tipo de arista.
 *
 * Dos consultas y no un JOIN con OR: la arista puede tener el concepto en
 * cualquiera de los dos extremos, y expresarlo en la condicion de union deja un
 * SQL que ni se lee ni usa los indices.
 */
async function relatedConcepts(
  db: Kysely<Database>,
  conceptId: string,
): Promise<{ name: string; relation: string }[]> {
  const neighbours = (side: "source_concept_id" | "target_concept_id") => {
    const other = side === "source_concept_id" ? "target_concept_id" : "source_concept_id";
    return db
      .selectFrom("relation_version as rv")
      .innerJoin("relation_head as rh", "rh.current_version_id", "rv.id")
      .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
      .innerJoin("concept_head as oh", "oh.concept_id", `rv.${other}`)
      .innerJoin("concept_version as ov", "ov.id", "oh.current_version_id")
      .select(["ov.name as name", "rt.code as relation", "rt.display_priority as priority"])
      .where(`rv.${side}`, "=", conceptId)
      .where("rv.status", "=", "published")
      .where("ov.status", "=", "published")
      .execute();
  };

  const [outgoing, incoming] = await Promise.all([
    neighbours("source_concept_id"),
    neighbours("target_concept_id"),
  ]);

  const seen = new Set<string>();
  return [...outgoing, ...incoming]
    .sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name))
    .filter((row) => (seen.has(row.name) ? false : seen.add(row.name) !== undefined))
    .slice(0, MAX_RELATED)
    .map((row) => ({ name: row.name, relation: row.relation }));
}

/** Contexto de un concepto a partir de su version. */
export async function conceptContext(
  db: Kysely<Database>,
  conceptVersionId: string,
): Promise<ConceptContext> {
  const row = await db
    .selectFrom("concept_version as cv")
    .innerJoin("concept as c", "c.id", "cv.concept_id")
    .leftJoin("concept_kind as k", "k.id", "cv.kind_id")
    .select(["cv.concept_id as conceptId", "cv.name as name", "c.slug as slug", "k.code as kindCode"])
    .where("cv.id", "=", conceptVersionId)
    .executeTakeFirstOrThrow();

  const [scope, related] = await Promise.all([
    conceptScope(db, row.conceptId),
    relatedConcepts(db, row.conceptId),
  ]);

  return {
    context: {
      entityType: "concept",
      entityName: row.name,
      canonicalId: row.slug,
      ...(scope.spaceName === undefined ? {} : { space: scope.spaceName }),
      ...(scope.domainNames.length === 0 ? {} : { domains: scope.domainNames }),
      ...(row.kindCode === null ? {} : { conceptKind: row.kindCode }),
      ...(related.length === 0 ? {} : { relatedConcepts: related }),
    },
    scope: { spaceId: scope.spaceId, domainIds: scope.domainIds },
  };
}

/** Contexto de una ruta: su dominio y su espacio son directos. */
export async function learningPathContext(
  db: Kysely<Database>,
  pathVersionId: string,
): Promise<ConceptContext> {
  const row = await db
    .selectFrom("learning_path_version as v")
    .innerJoin("learning_path as p", "p.id", "v.path_id")
    .innerJoin("domain as d", "d.id", "p.domain_id")
    .innerJoin("knowledge_space as s", "s.id", "d.knowledge_space_id")
    .select([
      "v.title as title",
      "d.id as domainId",
      "d.name as domainName",
      "s.id as spaceId",
      "s.name as spaceName",
    ])
    .where("v.id", "=", pathVersionId)
    .executeTakeFirstOrThrow();

  // Los conceptos que la ruta estudia son su contexto tecnico: sin ellos, el
  // titulo de un bloque se traduce a ciegas.
  const concepts = await db
    .selectFrom("learning_path_block_concept as use")
    .innerJoin("learning_path_block as block", "block.id", "use.learning_path_block_id")
    .innerJoin("concept_head as head", "head.concept_id", "use.concept_id")
    .innerJoin("concept_version as version", "version.id", "head.current_version_id")
    .select(["version.name as name", "use.role as role"])
    .distinct()
    .where("block.path_version_id", "=", pathVersionId)
    .orderBy("use.role", "asc")
    .orderBy("version.name", "asc")
    .limit(MAX_RELATED * 2)
    .execute();

  return {
    context: {
      entityType: "learning_path",
      entityName: row.title,
      space: row.spaceName,
      domains: [row.domainName],
      ...(concepts.length === 0
        ? {}
        : { relatedConcepts: concepts.map((item) => ({ name: item.name, relation: item.role })) }),
    },
    scope: { spaceId: row.spaceId, domainIds: [row.domainId] },
  };
}
