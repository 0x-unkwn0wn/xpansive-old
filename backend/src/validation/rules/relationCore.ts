/**
 * LAS SEIS REGLAS CORE DE LA SECCION 5.
 *
 * Mapeo con el enunciado, para que se pueda auditar de un vistazo:
 *
 *   1. Duplicado          -> relation_not_duplicated
 *   2. Auto-relacion      -> relation_not_self
 *   3. Ciclo ilegal       -> relation_no_illegal_cycle
 *   4. Cardinalidad       -> relation_respects_cardinality
 *   5. Huerfano           -> relation_endpoints_usable (rules/relation.ts) +
 *                            concept_deprecate_has_no_relations (rules/concept.ts)
 *   6. Coherencia dominio -> relation_domain_coherent
 *
 * Las reglas 3 y 4 son las unicas que no tienen ninguna red en la base de datos:
 * nada en el DDL impide un ciclo ni una violacion de one-to-one. Las demas
 * tienen indice o trigger detras, pero se comprueban aqui igual para avisar al
 * autor al proponer, en vez de dejarle descubrirlo al fusionar.
 *
 * Todas son reglas del MOTOR: hablan de aristas, tipos y cardinalidades, nunca
 * de informatica.
 */
import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database } from "../../db/schema.js";
import { getDomainByCode, findConceptBySlug } from "../../engine/concepts.js";
import {
  parseCreateRelationPayload,
  parseEditRelationPayload,
} from "../../engine/relationPayload.js";
import {
  findRelationTypeByCode,
  getCurrentRelationVersion,
  getRelationTypeById,
  type RelationTypeRef,
} from "../../engine/relations.js";
import type { Rule, RuleContext, Violation } from "../types.js";

/**
 * La arista que quedaria publicada si la propuesta se fusionara.
 *
 * Hace falta resolverla porque el payload de una edicion no lleva los extremos
 * (no son editables): salen de la version vigente. Las cuatro reglas de grafo
 * razonan sobre esta arista efectiva, no sobre lo que el autor escribio.
 */
interface ProposedEdge {
  domainId: string;
  sourceConceptId: string;
  targetConceptId: string;
  type: RelationTypeRef;
  /** id de la relacion que se esta editando; null si se esta creando. */
  relationId: string | null;
}

async function resolveProposedEdge(
  db: Kysely<Database>,
  proposal: RuleContext["proposal"],
): Promise<ProposedEdge | undefined> {
  if (proposal.kind === "create_relation") {
    const payload = parseCreateRelationPayload(proposal.payload);

    let domainId: string;
    try {
      domainId = (await getDomainByCode(db, payload.domain)).id;
    } catch {
      return undefined;
    }

    const [source, target, type] = await Promise.all([
      findConceptBySlug(db, domainId, payload.sourceSlug),
      findConceptBySlug(db, domainId, payload.targetSlug),
      findRelationTypeByCode(db, domainId, payload.relationType),
    ]);

    // Lo reportan relation_endpoints_usable y relation_type_resolvable; aqui
    // simplemente no hay arista sobre la que razonar.
    if (source === undefined || target === undefined || type === undefined) {
      return undefined;
    }

    return {
      domainId,
      sourceConceptId: source.id,
      targetConceptId: target.id,
      type,
      relationId: null,
    };
  }

  if (proposal.kind !== "edit_relation" || proposal.targetRelationId === null) {
    return undefined;
  }

  const current = await getCurrentRelationVersion(db, proposal.targetRelationId);
  if (current === undefined) return undefined;

  const payload = parseEditRelationPayload(proposal.payload);
  const type =
    payload.relationType === undefined
      ? await getRelationTypeById(db, current.relationTypeId)
      : await findRelationTypeByCode(db, current.domainId, payload.relationType);

  if (type === undefined) return undefined;

  return {
    domainId: current.domainId,
    sourceConceptId: current.sourceConceptId,
    targetConceptId: current.targetConceptId,
    type,
    relationId: current.relationId,
  };
}

const GRAPH_KINDS = ["create_relation", "edit_relation"] as const;

/** Nombre legible de un concepto, para los mensajes. */
async function slugOf(db: Kysely<Database>, conceptId: string): Promise<string> {
  const row = await db
    .selectFrom("concept")
    .select("slug")
    .where("id", "=", conceptId)
    .executeTakeFirst();
  return row?.slug ?? conceptId;
}

// ============================================================
// Regla 1 — Duplicado
// ============================================================

/**
 * Ya existe `(origen, destino, tipo)` publicado.
 *
 * `uniq_published_relation` lo impide en base de datos, pero eso solo salta al
 * fusionar. Aqui se avisa al proponer.
 *
 * Para los tipos SIMETRICOS se comprueba tambien la direccion contraria: si el
 * tipo es simetrico, "A compares_with B" y "B compares_with A" son la misma
 * afirmacion, y materializar las dos dibujaria dos aristas para un solo hecho.
 * El indice no puede verlo porque solo compara la tupla literal.
 */
const notDuplicated: Rule = {
  name: "relation_not_duplicated",
  appliesTo: GRAPH_KINDS,
  description:
    "No puede existir ya una relacion vigente con el mismo origen, destino y tipo " +
    "(ni la inversa, si el tipo es simetrico).",
  async run(context) {
    const { db, proposal } = context;
    const edge = await resolveProposedEdge(db, proposal);
    if (edge === undefined) return [];

    const pairs: Array<{ source: string; target: string; reversed: boolean }> = [
      { source: edge.sourceConceptId, target: edge.targetConceptId, reversed: false },
    ];
    if (edge.type.isSymmetric) {
      pairs.push({
        source: edge.targetConceptId,
        target: edge.sourceConceptId,
        reversed: true,
      });
    }

    const violations: Violation[] = [];

    for (const pair of pairs) {
      const existing = await db
        .selectFrom("relation_head as h")
        .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
        .select(["rv.relation_id as relationId"])
        .where("rv.status", "=", "published")
        .where("rv.source_concept_id", "=", pair.source)
        .where("rv.target_concept_id", "=", pair.target)
        .where("rv.relation_type_id", "=", edge.type.id)
        .$if(edge.relationId !== null, (qb) =>
          qb.where("rv.relation_id", "!=", edge.relationId!),
        )
        .executeTakeFirst();

      if (existing === undefined) continue;

      const [sourceSlug, targetSlug] = await Promise.all([
        slugOf(db, pair.source),
        slugOf(db, pair.target),
      ]);

      violations.push({
        rule: "relation_not_duplicated",
        severity: "error",
        message: pair.reversed
          ? `El tipo "${edge.type.code}" es simetrico y ya existe la relacion inversa ` +
            `"${sourceSlug} ${edge.type.code} ${targetSlug}". Es la misma afirmacion: ` +
            `declararla en las dos direcciones la duplicaria.`
          : `Ya existe una relacion vigente "${sourceSlug} ${edge.type.code} ${targetSlug}".`,
        context: {
          relationId: existing.relationId,
          symmetricReverse: pair.reversed,
        },
      });
    }

    return violations;
  },
};

// ============================================================
// Regla 2 — Auto-relacion
// ============================================================

/**
 * Origen y destino no pueden ser el mismo concepto.
 *
 * La defensa principal esta antes: el parseo del payload responde 400 y el
 * `CHECK (source_concept_id <> target_concept_id)` del DDL lo reimpide. Esta
 * regla lee el payload en crudo, sin pasar por el parser, para poder cubrir una
 * propuesta que se escribiera fuera de la API o antes de que existiera aquella
 * comprobacion: si se apoyara en el parser, este lanzaria y la violacion
 * apareceria como "la regla no pudo comprobarse", que no ayuda a nadie.
 */
const notSelfRelation: Rule = {
  name: "relation_not_self",
  appliesTo: ["create_relation"],
  description: "El origen y el destino de una relacion no pueden ser el mismo concepto.",
  async run(context) {
    const payload = context.proposal.payload;
    if (typeof payload !== "object" || payload === null) return [];

    const raw = payload as Record<string, unknown>;
    const source = raw["sourceSlug"];
    const target = raw["targetSlug"];

    if (typeof source !== "string" || typeof target !== "string") return [];
    if (source !== target) return [];

    return [
      {
        rule: "relation_not_self",
        severity: "error",
        message:
          `"${source}" no puede relacionarse consigo mismo: el origen y el destino ` +
          `deben ser conceptos distintos.`,
        context: { slug: source },
      },
    ];
  },
};

// ============================================================
// Regla 3 — Ciclo ilegal
// ============================================================

/**
 * Para un tipo con `allow_cycles = false`, la arista propuesta no puede cerrar
 * un ciclo en el subgrafo publicado de ESE tipo.
 *
 * No hay nada en la base de datos que lo impida: es una de las dos reglas que
 * solo existen aqui.
 *
 * La comprobacion es una busqueda de alcanzabilidad: si desde el destino ya se
 * puede volver al origen siguiendo aristas publicadas del mismo tipo, anadir
 * origen -> destino cierra el ciclo. Se resuelve con un CTE recursivo para no
 * traerse el subgrafo entero a memoria, y el `path` que devuelve es el ciclo
 * concreto, que se le muestra al revisor en vez de un "hay un ciclo" a secas.
 *
 * El array `path` evita revisitar nodos, asi que la recursion termina siempre
 * aunque el subgrafo ya tuviera ciclos por datos sembrados a mano.
 */
const noIllegalCycle: Rule = {
  name: "relation_no_illegal_cycle",
  appliesTo: GRAPH_KINDS,
  description:
    "En un tipo con allow_cycles = false, la arista no puede cerrar un ciclo en el " +
    "subgrafo publicado de ese tipo.",
  async run(context) {
    const { db, proposal } = context;
    const edge = await resolveProposedEdge(db, proposal);
    if (edge === undefined) return [];
    if (edge.type.allowCycles) return [];

    // Camino destino -> ... -> origen usando solo aristas vigentes de este tipo.
    // Excluye la propia relacion cuando se esta editando: la version que hoy
    // ocupa el grafo va a ser sustituida por la propuesta.
    const excluded = edge.relationId;
    const found = await sql<{ path: string[] }>`
      WITH RECURSIVE reach(node, path) AS (
        SELECT ${edge.targetConceptId}::uuid, ARRAY[${edge.targetConceptId}::uuid]
        UNION ALL
        SELECT rv.target_concept_id, reach.path || rv.target_concept_id
          FROM reach
          JOIN relation_head h ON true
          JOIN relation_version rv ON rv.id = h.current_version_id
         WHERE rv.source_concept_id = reach.node
           AND rv.status = 'published'
           AND rv.relation_type_id = ${edge.type.id}::uuid
           AND (${excluded}::uuid IS NULL OR rv.relation_id <> ${excluded}::uuid)
           AND NOT rv.target_concept_id = ANY(reach.path)
      )
      SELECT path FROM reach WHERE node = ${edge.sourceConceptId}::uuid LIMIT 1
    `.execute(db);

    const hit = found.rows[0];
    if (hit === undefined) return [];

    // El ciclo completo es origen -> (camino encontrado), que acaba en origen.
    const cycleIds = [edge.sourceConceptId, ...hit.path];
    const slugs = await Promise.all(cycleIds.map((id) => slugOf(db, id)));

    return [
      {
        rule: "relation_no_illegal_cycle",
        severity: "error",
        message:
          `La relacion cerraria un ciclo en "${edge.type.code}", que no admite ciclos: ` +
          slugs.join(" -> ") +
          ".",
        context: { relationType: edge.type.code, cycle: slugs },
      },
    ];
  },
};

// ============================================================
// Regla 4 — Cardinalidad
// ============================================================

/**
 * Con `cardinality = 'one-to-one'`, ni el origen ni el destino pueden tener ya
 * otra relacion vigente de ese tipo.
 *
 * La otra regla sin red en la base de datos.
 *
 * `one-to-many` no se comprueba todavia: la seccion 5 solo pide one-to-one, y
 * decidir de que lado cae el limite es una eleccion de modelado que conviene
 * acordar antes. Queda anotado como hueco conocido.
 */
const respectsCardinality: Rule = {
  name: "relation_respects_cardinality",
  appliesTo: GRAPH_KINDS,
  description:
    "Con cardinality = one-to-one, ni el origen ni el destino pueden tener ya otra " +
    "relacion vigente de ese tipo.",
  async run(context) {
    const { db, proposal } = context;
    const edge = await resolveProposedEdge(db, proposal);
    if (edge === undefined) return [];
    if (edge.type.cardinality !== "one-to-one") return [];

    const violations: Violation[] = [];

    const ends = [
      { role: "origen", column: "rv.source_concept_id" as const, conceptId: edge.sourceConceptId },
      { role: "destino", column: "rv.target_concept_id" as const, conceptId: edge.targetConceptId },
    ];

    for (const end of ends) {
      const existing = await db
        .selectFrom("relation_head as h")
        .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
        .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
        .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
        .select([
          "rv.relation_id as relationId",
          "sc.slug as sourceSlug",
          "tc.slug as targetSlug",
        ])
        .where("rv.status", "=", "published")
        .where("rv.relation_type_id", "=", edge.type.id)
        .where(end.column, "=", end.conceptId)
        .$if(edge.relationId !== null, (qb) =>
          qb.where("rv.relation_id", "!=", edge.relationId!),
        )
        .executeTakeFirst();

      if (existing === undefined) continue;

      const slug = await slugOf(db, end.conceptId);
      violations.push({
        rule: "relation_respects_cardinality",
        severity: "error",
        message:
          `El tipo "${edge.type.code}" es one-to-one y "${slug}" ya participa como ` +
          `${end.role} en "${existing.sourceSlug} ${edge.type.code} ${existing.targetSlug}".`,
        context: {
          relationType: edge.type.code,
          cardinality: edge.type.cardinality,
          role: end.role,
          slug,
          conflictingRelationId: existing.relationId,
        },
      });
    }

    return violations;
  },
};

// ============================================================
// Regla 6 — Coherencia de dominio
// ============================================================

/**
 * Los dos extremos y el tipo tienen que vivir en el mismo dominio.
 *
 * El trigger `check_relation_domain` ya lo fuerza en base de datos; el enunciado
 * pide explicitamente que la API lo reporte como error legible y no como un 500
 * crudo de Postgres. Se comprueba aqui para avisar al proponer, y
 * `translateDatabaseError` cubre el caso de que el trigger salte igualmente.
 */
const domainCoherent: Rule = {
  name: "relation_domain_coherent",
  appliesTo: GRAPH_KINDS,
  description:
    "Origen, destino y tipo de relacion deben pertenecer al mismo dominio " +
    "(el tipo puede ser generico del motor).",
  async run(context) {
    const { db, proposal } = context;

    // No se usa resolveProposedEdge: esta regla tiene que poder ver justo el caso
    // que aquel descarta, el de un extremo que no pertenece al dominio.
    if (proposal.kind !== "create_relation") return [];
    const payload = parseCreateRelationPayload(proposal.payload);

    let domainId: string;
    try {
      domainId = (await getDomainByCode(db, payload.domain)).id;
    } catch {
      return [];
    }

    const violations: Violation[] = [];

    for (const [role, slug] of [
      ["origen", payload.sourceSlug],
      ["destino", payload.targetSlug],
    ] as const) {
      const elsewhere = await db
        .selectFrom("concept as c")
        .innerJoin("domain as d", "d.id", "c.domain_id")
        .select(["d.code as domainCode"])
        .where("c.slug", "=", slug)
        .where("c.domain_id", "!=", domainId)
        .executeTakeFirst();

      const here = await findConceptBySlug(db, domainId, slug);
      if (here !== undefined || elsewhere === undefined) continue;

      violations.push({
        rule: "relation_domain_coherent",
        severity: "error",
        message:
          `El concepto ${role} "${slug}" pertenece al dominio "${elsewhere.domainCode}", ` +
          `no a "${payload.domain}". Una relacion no puede cruzar dominios.`,
        context: { role, slug, foundIn: elsewhere.domainCode, expected: payload.domain },
      });
    }

    const type = await db
      .selectFrom("relation_type as rt")
      .innerJoin("domain as d", "d.id", "rt.domain_id")
      .select("d.code as domainCode")
      .where("rt.code", "=", payload.relationType)
      .where("rt.domain_id", "!=", domainId)
      .executeTakeFirst();

    const typeHere = await findRelationTypeByCode(db, domainId, payload.relationType);
    if (typeHere === undefined && type !== undefined) {
      violations.push({
        rule: "relation_domain_coherent",
        severity: "error",
        message:
          `El tipo de relacion "${payload.relationType}" pertenece al dominio ` +
          `"${type.domainCode}", no a "${payload.domain}".`,
        context: {
          relationType: payload.relationType,
          foundIn: type.domainCode,
          expected: payload.domain,
        },
      });
    }

    return violations;
  },
};

export const relationCoreRules: readonly Rule[] = [
  notDuplicated,
  notSelfRelation,
  noIllegalCycle,
  respectsCardinality,
  domainCoherent,
];
