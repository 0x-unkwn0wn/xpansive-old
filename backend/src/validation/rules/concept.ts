/**
 * Reglas de validacion para propuestas de concepto.
 *
 * Son reglas del MOTOR, no del dominio: hablan de identidad, clasificacion,
 * estado y respaldo documental, nunca de informatica. Ninguna sabe que existe
 * TCP.
 *
 * Las seis reglas core de la seccion 5 (duplicado, auto-relacion, ciclo ilegal,
 * cardinalidad, huerfano, coherencia de dominio) son sobre relaciones y viven en
 * `relationCore.ts`. La unica de este fichero que mira aristas es
 * `concept_deprecate_has_no_relations`, y lo hace para no retirar un concepto
 * dejando aristas colgando.
 */
import { sql } from "kysely";
import {
  findConceptKindByCode,
  getCurrentVersion,
  getDomainByCode,
} from "../../engine/concepts.js";
import {
  parseCreateConceptPayload,
  parseEditConceptPayload,
  type EvidenceInput,
} from "../../engine/conceptPayload.js";
import type { Rule, RuleContext, Violation } from "../types.js";

/** Resuelve el dominio implicado por la propuesta, venga del payload o del target. */
async function resolveDomainId(
  context: RuleContext,
): Promise<{ domainId: string } | { error: Violation }> {
  const { db, proposal } = context;

  if (proposal.kind === "create_concept") {
    const payload = parseCreateConceptPayload(proposal.payload);
    try {
      const domain = await getDomainByCode(db, payload.domain);
      return { domainId: domain.id };
    } catch {
      return {
        error: {
          rule: "concept_domain_exists",
          severity: "error",
          message: `El dominio "${payload.domain}" no existe.`,
          context: { domain: payload.domain },
        },
      };
    }
  }

  if (proposal.targetConceptId === null) {
    return {
      error: {
        rule: "concept_target_present",
        severity: "error",
        message:
          "La propuesta no indica sobre que concepto actua (target_concept_id vacio).",
      },
    };
  }

  const concept = await db
    .selectFrom("concept")
    .select("domain_id")
    .where("id", "=", proposal.targetConceptId)
    .executeTakeFirst();

  if (concept === undefined) {
    return {
      error: {
        rule: "concept_target_exists",
        severity: "error",
        message: "El concepto sobre el que actua la propuesta no existe.",
        context: { conceptId: proposal.targetConceptId },
      },
    };
  }

  return { domainId: concept.domain_id };
}

/**
 * El slug es la URL publica y es unico por dominio (UNIQUE (domain_id, slug)).
 * Si esta tomado, la propuesta no puede fusionarse: seria un segundo concepto
 * para la misma identidad, justo lo que prohibe el principio 1.
 */
const slugAvailable: Rule = {
  name: "concept_slug_available",
  appliesTo: ["create_concept"],
  description:
    "El slug propuesto no puede estar ya usado por otro concepto del dominio.",
  async run(context) {
    const payload = parseCreateConceptPayload(context.proposal.payload);
    const resolved = await resolveDomainId(context);
    if ("error" in resolved) return [resolved.error];

    const existing = await context.db
      .selectFrom("concept")
      .select("id")
      .where("domain_id", "=", resolved.domainId)
      .where("slug", "=", payload.slug)
      .executeTakeFirst();

    if (existing === undefined) return [];

    return [
      {
        rule: "concept_slug_available",
        severity: "error",
        message: `Ya existe un concepto con el slug "${payload.slug}" en el dominio "${payload.domain}".`,
        context: { slug: payload.slug, conceptId: existing.id },
      },
    ];
  },
};

/**
 * La clasificacion debe existir y ser generica o del propio dominio. El trigger
 * check_concept_kind_domain lo fuerza en base de datos; aqui se reporta legible
 * antes de llegar a el.
 */
const kindResolvable: Rule = {
  name: "concept_kind_resolvable",
  appliesTo: ["create_concept", "edit_concept"],
  description:
    "La clasificacion (concept_kind) debe existir y ser generica o del dominio del concepto.",
  async run(context) {
    const { proposal } = context;
    const kindCode =
      proposal.kind === "create_concept"
        ? parseCreateConceptPayload(proposal.payload).kind
        : parseEditConceptPayload(proposal.payload).kind;

    // En una edicion la clasificacion es opcional: si no se toca, se arrastra.
    if (kindCode === undefined) return [];

    const resolved = await resolveDomainId(context);
    if ("error" in resolved) return [resolved.error];

    const kind = await findConceptKindByCode(context.db, resolved.domainId, kindCode);
    if (kind !== undefined) return [];

    const available = await context.db
      .selectFrom("concept_kind")
      .select("code")
      .where((eb) =>
        eb.or([eb("domain_id", "is", null), eb("domain_id", "=", resolved.domainId)]),
      )
      .orderBy("code", "asc")
      .execute();

    return [
      {
        rule: "concept_kind_resolvable",
        severity: "error",
        message: `La clasificacion "${kindCode}" no existe en este dominio.`,
        context: { kind: kindCode, available: available.map((k) => k.code) },
      },
    ];
  },
};

/**
 * Editar o deprecar exige un concepto vigente. Sin head no hay version de la que
 * partir para construir la siguiente.
 */
const targetIsEditable: Rule = {
  name: "concept_target_editable",
  appliesTo: ["edit_concept", "deprecate_concept"],
  description:
    "El concepto objetivo debe existir, tener version vigente y no estar ya deprecado.",
  async run(context) {
    const { db, proposal } = context;

    if (proposal.targetConceptId === null) {
      return [
        {
          rule: "concept_target_editable",
          severity: "error",
          message:
            "La propuesta no indica sobre que concepto actua (target_concept_id vacio).",
        },
      ];
    }

    const current = await getCurrentVersion(db, proposal.targetConceptId);
    if (current === undefined) {
      return [
        {
          rule: "concept_target_editable",
          severity: "error",
          message: "El concepto objetivo no existe o no tiene version vigente.",
          context: { conceptId: proposal.targetConceptId },
        },
      ];
    }

    if (current.status === "deprecated") {
      return [
        {
          rule: "concept_target_editable",
          severity: "error",
          message:
            proposal.kind === "deprecate_concept"
              ? `El concepto "${current.slug}" ya esta deprecado.`
              : `El concepto "${current.slug}" esta deprecado: no se puede editar.`,
          context: { conceptId: current.conceptId, slug: current.slug },
        },
      ];
    }

    return [];
  },
};

/**
 * Una edicion que no cambia nada crearia una version identica a la vigente y
 * ensuciaria la historia sin aportar. Se compara contra el estado vigente, no
 * contra lo que el autor escribio al abrir la propuesta.
 */
const editChangesSomething: Rule = {
  name: "concept_edit_is_a_change",
  appliesTo: ["edit_concept"],
  description:
    "Una edicion debe diferir de la version vigente en algo mas que el formato.",
  async run(context) {
    const { db, proposal } = context;
    if (proposal.targetConceptId === null) return [];

    const payload = parseEditConceptPayload(proposal.payload);
    const current = await getCurrentVersion(db, proposal.targetConceptId);
    if (current === undefined) return [];

    // Evidencia nueva ya es un cambio real sobre la version.
    if (payload.evidence.length > 0) return [];

    const changed: string[] = [];
    if (payload.name !== undefined && payload.name !== current.name) changed.push("name");
    if (payload.summary !== undefined && payload.summary !== current.summary) {
      changed.push("summary");
    }
    if (payload.body !== undefined && payload.body !== current.body) changed.push("body");
    if (
      payload.aliases !== undefined &&
      JSON.stringify(payload.aliases) !== JSON.stringify(current.aliases)
    ) {
      changed.push("aliases");
    }
    if (payload.kind !== undefined) {
      const resolved = await resolveDomainId(context);
      if (!("error" in resolved)) {
        const kind = await findConceptKindByCode(db, resolved.domainId, payload.kind);
        if (kind !== undefined && kind.id !== current.kindId) changed.push("kind");
      }
    }

    if (changed.length > 0) return [];

    return [
      {
        rule: "concept_edit_is_a_change",
        severity: "error",
        message:
          "La propuesta no cambia nada respecto a la version vigente. " +
          "Puede que otro cambio con el mismo contenido se fusionara antes.",
        context: { conceptId: current.conceptId, currentVersion: current.versionNum },
      },
    ];
  },
};

/**
 * Principio 1: cada concepto existe una unica vez. Un nombre o alias que ya usa
 * otro concepto del dominio suele significar duplicado, pero no siempre (hay
 * homonimos legitimos), asi que avisa en vez de bloquear y deja decidir al
 * revisor.
 */
const nameNotTaken: Rule = {
  name: "concept_name_looks_duplicated",
  appliesTo: ["create_concept", "edit_concept"],
  description:
    "Avisa si el nombre o algun alias ya lo usa otro concepto vigente del dominio.",
  async run(context) {
    const { db, proposal } = context;
    const resolved = await resolveDomainId(context);
    if ("error" in resolved) return [];

    const candidates: string[] = [];
    if (proposal.kind === "create_concept") {
      const payload = parseCreateConceptPayload(proposal.payload);
      candidates.push(payload.name, ...payload.aliases);
    } else {
      const payload = parseEditConceptPayload(proposal.payload);
      if (payload.name !== undefined) candidates.push(payload.name);
      if (payload.aliases !== undefined) candidates.push(...payload.aliases);
    }

    if (candidates.length === 0) return [];

    const needles = candidates.map((c) => c.toLowerCase());
    const clashes = await db
      .selectFrom("concept as c")
      .innerJoin("concept_head as h", "h.concept_id", "c.id")
      .innerJoin("concept_version as cv", "cv.id", "h.current_version_id")
      .select(["c.id as conceptId", "c.slug as slug", "cv.name as name"])
      .where("c.domain_id", "=", resolved.domainId)
      .$if(proposal.targetConceptId !== null, (qb) =>
        qb.where("c.id", "!=", proposal.targetConceptId!),
      )
      .where(
        sql<boolean>`(
          lower(cv.name) = ANY(${needles})
          OR EXISTS (
            SELECT 1 FROM unnest(cv.aliases) AS alias
            WHERE lower(alias) = ANY(${needles})
          )
        )`,
      )
      .execute();

    return clashes.map((clash) => ({
      rule: "concept_name_looks_duplicated",
      severity: "warning" as const,
      message:
        `El concepto "${clash.name}" (/${clash.slug}) ya usa uno de los nombres o ` +
        `alias propuestos. Confirma que no es un duplicado.`,
      context: { conceptId: clash.conceptId, slug: clash.slug, name: clash.name },
    }));
  },
};

/** Una fuente referenciada por id tiene que existir, o el merge fallaria por FK. */
const evidenceSourcesExist: Rule = {
  name: "concept_evidence_sources_exist",
  appliesTo: ["create_concept", "edit_concept"],
  description: "Las fuentes referenciadas por id deben existir.",
  async run(context) {
    const { db, proposal } = context;
    const evidence: EvidenceInput[] =
      proposal.kind === "create_concept"
        ? parseCreateConceptPayload(proposal.payload).evidence
        : parseEditConceptPayload(proposal.payload).evidence;

    const ids = evidence
      .filter((e): e is Extract<EvidenceInput, { kind: "existing" }> => e.kind === "existing")
      .map((e) => e.sourceId);

    if (ids.length === 0) return [];

    const found = await db
      .selectFrom("source")
      .select("id")
      .where("id", "in", ids)
      .execute();

    const foundIds = new Set(found.map((row) => row.id));
    return ids
      .filter((id) => !foundIds.has(id))
      .map((id) => ({
        rule: "concept_evidence_sources_exist",
        severity: "error" as const,
        message: `La fuente ${id} no existe.`,
        context: { sourceId: id },
      }));
  },
};

/**
 * Principio 3: el contenido esta respaldado por fuentes. No se bloquea porque un
 * borrador legitimo puede empezar sin cita, pero el revisor debe verlo.
 */
const hasEvidence: Rule = {
  name: "concept_has_evidence",
  appliesTo: ["create_concept", "edit_concept"],
  description:
    "Avisa si la version resultante se quedaria sin ninguna fuente que la respalde.",
  async run(context) {
    const { db, proposal } = context;

    if (proposal.kind === "create_concept") {
      const payload = parseCreateConceptPayload(proposal.payload);
      if (payload.evidence.length > 0) return [];
      return [
        {
          rule: "concept_has_evidence",
          severity: "warning",
          message:
            "El concepto se publicaria sin ninguna fuente. El contenido deberia estar " +
            "respaldado por al menos una referencia verificable.",
          context: { slug: payload.slug },
        },
      ];
    }

    const payload = parseEditConceptPayload(proposal.payload);
    if (payload.evidence.length > 0) return [];
    if (proposal.targetConceptId === null) return [];

    const current = await getCurrentVersion(db, proposal.targetConceptId);
    if (current === undefined) return [];

    // La evidencia se arrastra al fusionar, asi que solo avisamos si la version
    // vigente tampoco tenia ninguna.
    const inherited = await db
      .selectFrom("evidence")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .where("concept_version_id", "=", current.versionId)
      .executeTakeFirstOrThrow();

    if (Number(inherited.total) > 0) return [];

    return [
      {
        rule: "concept_has_evidence",
        severity: "warning",
        message:
          `El concepto "${current.slug}" seguiria sin ninguna fuente que lo respalde.`,
        context: { conceptId: current.conceptId, slug: current.slug },
      },
    ];
  },
};

/**
 * Deprecar un concepto con aristas publicadas incidentes dejaria el grafo
 * incoherente: relaciones vivas apuntando a algo retirado.
 *
 * En el MVP no hay cascada automatica a proposito. Deprecar en cascada decidiria
 * por el autor que aristas sobran, y esa es justo la clase de decision que el
 * flujo de revision existe para no tomar sola. Se bloquea y se devuelve la lista
 * de lo que hay que deprecar primero.
 *
 * Mas adelante cabria una propuesta atomica que depreque el concepto y sus
 * aristas de una vez; eso necesitaria un payload compuesto y queda fuera del MVP.
 */
const deprecateHasNoLiveRelations: Rule = {
  name: "concept_deprecate_has_no_relations",
  appliesTo: ["deprecate_concept"],
  description:
    "No se puede deprecar un concepto mientras tenga relaciones publicadas incidentes.",
  async run(context) {
    const { db, proposal } = context;
    if (proposal.targetConceptId === null) return [];

    const incident = await db
      .selectFrom("relation as r")
      .innerJoin("relation_head as h", "h.relation_id", "r.id")
      .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
      .innerJoin("relation_type as rt", "rt.id", "rv.relation_type_id")
      .innerJoin("concept as sc", "sc.id", "rv.source_concept_id")
      .innerJoin("concept as tc", "tc.id", "rv.target_concept_id")
      .select([
        "r.id as relationId",
        "sc.slug as sourceSlug",
        "rt.code as relationType",
        "tc.slug as targetSlug",
      ])
      .where("rv.status", "=", "published")
      .where((eb) =>
        eb.or([
          eb("rv.source_concept_id", "=", proposal.targetConceptId!),
          eb("rv.target_concept_id", "=", proposal.targetConceptId!),
        ]),
      )
      .orderBy("rt.code", "asc")
      .execute();

    if (incident.length === 0) return [];

    return [
      {
        rule: "concept_deprecate_has_no_relations",
        severity: "error",
        message:
          `El concepto tiene ${incident.length} relacion(es) publicada(s) que dependen de el. ` +
          `Depreca primero esas aristas: ` +
          incident
            .map((r) => `${r.sourceSlug} ${r.relationType} ${r.targetSlug}`)
            .join("; ") +
          ".",
        context: {
          // La lista va tambien estructurada para que la UI pueda ofrecer
          // "deprecar esta arista" como accion, sin parsear el mensaje.
          relations: incident,
        },
      },
    ];
  },
};

export const conceptRules: readonly Rule[] = [
  slugAvailable,
  kindResolvable,
  targetIsEditable,
  editChangesSomething,
  evidenceSourcesExist,
  nameNotTaken,
  hasEvidence,
  deprecateHasNoLiveRelations,
];
