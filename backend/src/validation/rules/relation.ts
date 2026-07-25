/**
 * Reglas de validacion para propuestas de relacion.
 *
 * ALCANCE (fase 3): aqui estan solo las reglas de *resolubilidad* — que los
 * extremos existan y esten vigentes, que el tipo exista, que las fuentes
 * referenciadas existan. Son las analogas de las de concepto y sin ellas el
 * flujo no podria dar feedback util al autor.
 *
 * Las SEIS reglas core de la seccion 5 (duplicado, auto-relacion, ciclo ilegal,
 * cardinalidad one-to-one, huerfano, coherencia de dominio) son de la FASE 4.
 * Hasta entonces, y para que quede claro que se cubre y que no:
 *
 *  - duplicado y coherencia de dominio: el esquema los impide (indice
 *    uniq_published_relation y trigger check_relation_domain). Al fusionar salen
 *    como 409 legible, no como un 500, pero no se avisa antes de tiempo.
 *  - auto-relacion: se corta al parsear el payload (400) y el CHECK del DDL lo
 *    vuelve a impedir.
 *  - huerfano: cubierto parcialmente aqui (extremos inexistentes o deprecados).
 *  - ciclo ilegal y cardinalidad one-to-one: NO se comprueban todavia. Nada en
 *    la base los impide, asi que hasta la fase 4 se pueden fusionar relaciones
 *    que creen un ciclo en un tipo con allow_cycles = false o que rompan un
 *    one-to-one. Es la deuda conocida de esta fase.
 */
import { getCurrentVersion, getDomainByCode } from "../../engine/concepts.js";
import { referencedSourceIds, type EvidenceInput } from "../../engine/evidence.js";
import {
  parseCreateRelationPayload,
  parseEditRelationPayload,
} from "../../engine/relationPayload.js";
import {
  findRelationTypeByCode,
  getCurrentRelationVersion,
} from "../../engine/relations.js";
import type { Rule, RuleContext, Violation } from "../types.js";

/**
 * Los dos extremos deben existir y estar vigentes. Una relacion hacia un
 * concepto inexistente o deprecado deja el grafo incoherente: el mapa dibujaria
 * una arista que no lleva a ningun sitio util.
 */
const endpointsUsable: Rule = {
  name: "relation_endpoints_usable",
  appliesTo: ["create_relation"],
  description:
    "El origen y el destino deben existir en el dominio, tener version vigente y no estar deprecados.",
  async run(context) {
    const { db, proposal } = context;
    const payload = parseCreateRelationPayload(proposal.payload);

    let domainId: string;
    try {
      domainId = (await getDomainByCode(db, payload.domain)).id;
    } catch {
      return [
        {
          rule: "relation_endpoints_usable",
          severity: "error",
          message: `El dominio "${payload.domain}" no existe.`,
          context: { domain: payload.domain },
        },
      ];
    }

    const violations: Violation[] = [];

    for (const [role, slug] of [
      ["origen", payload.sourceSlug],
      ["destino", payload.targetSlug],
    ] as const) {
      const concept = await db
        .selectFrom("concept")
        .select("id")
        .where("domain_id", "=", domainId)
        .where("slug", "=", slug)
        .executeTakeFirst();

      if (concept === undefined) {
        violations.push({
          rule: "relation_endpoints_usable",
          severity: "error",
          message: `El concepto ${role} "${slug}" no existe en el dominio "${payload.domain}".`,
          context: { role, slug },
        });
        continue;
      }

      const current = await getCurrentVersion(db, concept.id);
      if (current === undefined) {
        violations.push({
          rule: "relation_endpoints_usable",
          severity: "error",
          message: `El concepto ${role} "${slug}" no tiene version vigente.`,
          context: { role, slug },
        });
        continue;
      }

      if (current.status === "deprecated") {
        violations.push({
          rule: "relation_endpoints_usable",
          severity: "error",
          message: `El concepto ${role} "${slug}" esta deprecado: no se le pueden colgar relaciones nuevas.`,
          context: { role, slug },
        });
      }
    }

    return violations;
  },
};

/**
 * El tipo debe existir y ser generico o del dominio. El trigger
 * check_relation_domain lo fuerza; aqui se reporta legible antes de llegar a el.
 */
const typeResolvable: Rule = {
  name: "relation_type_resolvable",
  appliesTo: ["create_relation", "edit_relation"],
  description:
    "El tipo de relacion debe existir y ser generico o del dominio de los conceptos.",
  async run(context) {
    const { db, proposal } = context;

    let typeCode: string | undefined;
    let domainId: string | undefined;

    if (proposal.kind === "create_relation") {
      const payload = parseCreateRelationPayload(proposal.payload);
      typeCode = payload.relationType;
      try {
        domainId = (await getDomainByCode(db, payload.domain)).id;
      } catch {
        // Ya lo reporta relation_endpoints_usable; no se duplica el aviso.
        return [];
      }
    } else {
      typeCode = parseEditRelationPayload(proposal.payload).relationType;
      // En una edicion el tipo es opcional: si no se toca, se arrastra.
      if (typeCode === undefined) return [];
      if (proposal.targetRelationId === null) return [];
      const current = await getCurrentRelationVersion(db, proposal.targetRelationId);
      if (current === undefined) return [];
      domainId = current.domainId;
    }

    const type = await findRelationTypeByCode(db, domainId, typeCode);
    if (type !== undefined) return [];

    const available = await db
      .selectFrom("relation_type")
      .select("code")
      .where((eb) =>
        eb.or([eb("domain_id", "is", null), eb("domain_id", "=", domainId!)]),
      )
      .orderBy("code", "asc")
      .execute();

    return [
      {
        rule: "relation_type_resolvable",
        severity: "error",
        message: `El tipo de relacion "${typeCode}" no existe en este dominio.`,
        context: { relationType: typeCode, available: available.map((t) => t.code) },
      },
    ];
  },
};

/** Editar o deprecar exige una relacion vigente y no deprecada. */
const targetRelationEditable: Rule = {
  name: "relation_target_editable",
  appliesTo: ["edit_relation", "deprecate_relation"],
  description:
    "La relacion objetivo debe existir, tener version vigente y no estar ya deprecada.",
  async run(context) {
    const { db, proposal } = context;

    if (proposal.targetRelationId === null) {
      return [
        {
          rule: "relation_target_editable",
          severity: "error",
          message:
            "La propuesta no indica sobre que relacion actua (target_relation_id vacio).",
        },
      ];
    }

    const current = await getCurrentRelationVersion(db, proposal.targetRelationId);
    if (current === undefined) {
      return [
        {
          rule: "relation_target_editable",
          severity: "error",
          message: "La relacion objetivo no existe o no tiene version vigente.",
          context: { relationId: proposal.targetRelationId },
        },
      ];
    }

    if (current.status === "deprecated") {
      return [
        {
          rule: "relation_target_editable",
          severity: "error",
          message:
            proposal.kind === "deprecate_relation"
              ? "La relacion ya esta deprecada."
              : "La relacion esta deprecada: no se puede editar.",
          context: { relationId: current.relationId },
        },
      ];
    }

    return [];
  },
};

/**
 * Reclasificar al mismo tipo que ya tiene crearia una version identica y
 * ensuciaria la historia. Se compara contra el estado vigente, no contra lo que
 * el autor vio al abrir la propuesta.
 */
const editChangesType: Rule = {
  name: "relation_edit_is_a_change",
  appliesTo: ["edit_relation"],
  description: "Una reclasificacion debe cambiar el tipo respecto a la version vigente.",
  async run(context) {
    const { db, proposal } = context;
    if (proposal.targetRelationId === null) return [];

    const payload = parseEditRelationPayload(proposal.payload);
    // Anadir evidencia ya es un cambio real sobre la version.
    if (payload.evidence.length > 0) return [];
    if (payload.relationType === undefined) return [];

    const current = await getCurrentRelationVersion(db, proposal.targetRelationId);
    if (current === undefined) return [];

    const type = await findRelationTypeByCode(db, current.domainId, payload.relationType);
    if (type === undefined || type.id !== current.relationTypeId) return [];

    return [
      {
        rule: "relation_edit_is_a_change",
        severity: "error",
        message: `La relacion ya es de tipo "${payload.relationType}": la propuesta no cambia nada.`,
        context: { relationId: current.relationId, relationType: payload.relationType },
      },
    ];
  },
};

/** Una fuente referenciada por id tiene que existir, o el merge fallaria por FK. */
const evidenceSourcesExist: Rule = {
  name: "relation_evidence_sources_exist",
  appliesTo: ["create_relation", "edit_relation"],
  description: "Las fuentes referenciadas por id deben existir.",
  async run(context) {
    const { db, proposal } = context;
    const evidence: EvidenceInput[] =
      proposal.kind === "create_relation"
        ? parseCreateRelationPayload(proposal.payload).evidence
        : parseEditRelationPayload(proposal.payload).evidence;

    const ids = referencedSourceIds(evidence);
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
        rule: "relation_evidence_sources_exist",
        severity: "error" as const,
        message: `La fuente ${id} no existe.`,
        context: { sourceId: id },
      }));
  },
};

/**
 * Principio 3: tambien las relaciones se respaldan con fuentes. Afirmar que
 * "A requiere B" es una afirmacion tecnica y merece cita igual que un concepto.
 * Avisa sin bloquear, como en los conceptos.
 */
const hasEvidence: Rule = {
  name: "relation_has_evidence",
  appliesTo: ["create_relation"],
  description: "Avisa si la relacion se publicaria sin ninguna fuente que la respalde.",
  async run(context) {
    const payload = parseCreateRelationPayload(context.proposal.payload);
    if (payload.evidence.length > 0) return [];

    return [
      {
        rule: "relation_has_evidence",
        severity: "warning",
        message:
          `La relacion "${payload.sourceSlug} ${payload.relationType} ${payload.targetSlug}" ` +
          `se publicaria sin ninguna fuente. Afirmar una dependencia tambien deberia citarse.`,
        context: {
          sourceSlug: payload.sourceSlug,
          relationType: payload.relationType,
          targetSlug: payload.targetSlug,
        },
      },
    ];
  },
};

export const relationRules: readonly Rule[] = [
  endpointsUsable,
  typeResolvable,
  targetRelationEditable,
  editChangesType,
  evidenceSourcesExist,
  hasEvidence,
];
