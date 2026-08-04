/**
 * Reglas de validacion para propuestas de relacion: las de *resolubilidad*.
 *
 * Que los extremos existan y esten vigentes, que el tipo exista, que las fuentes
 * referenciadas existan. Sin ellas el flujo no podria dar feedback util al autor.
 *
 * Se ejecutan ANTES que las de grafo a proposito: si un extremo no existe, el
 * autor debe ver ese error arriba y no una cascada de reglas que no pudieron
 * comprobarse.
 *
 * Las reglas core de la seccion 5 que razonan sobre el grafo publicado (duplicado,
 * auto-relacion, ciclo ilegal, cardinalidad one-to-one) NO estan aqui: viven en
 * `relationCore.ts`. La unica que se reparte entre los dos ficheros es la de
 * huerfano: los extremos inexistentes o deprecados se cortan aqui.
 */
import { findConceptBySlug, getCurrentVersion } from "../../engine/concepts.js";
import { referencedSourceIds, type EvidenceInput } from "../../engine/evidence.js";
import {
  parseCreateRelationPayload,
  parseEditRelationPayload,
} from "../../engine/relationPayload.js";
import {
  findRelationTypeByCode,
  getCurrentRelationVersion,
} from "../../engine/relations.js";
import type { Rule, Violation } from "../types.js";

/**
 * Los dos extremos deben existir y estar vigentes. Una relacion hacia un
 * concepto inexistente o deprecado deja el grafo incoherente: el mapa dibujaria
 * una arista que no lleva a ningun sitio util.
 */
const endpointsUsable: Rule = {
  name: "relation_endpoints_usable",
  appliesTo: ["create_relation"],
  description:
    "El origen y el destino deben existir, tener version vigente y no estar deprecados.",
  async run(context) {
    const { db, proposal } = context;
    const payload = parseCreateRelationPayload(proposal.payload);

    const violations: Violation[] = [];

    // El slug basta para localizar cada extremo: es unico en todo el catalogo
    // desde la 0014. Antes habia que resolver primero el dominio de cada uno,
    // porque el mismo slug podia existir en varios.
    for (const [role, slug] of [
      ["origen", payload.sourceSlug],
      ["destino", payload.targetSlug],
    ] as const) {
      const concept = await findConceptBySlug(db, slug);

      if (concept === undefined) {
        violations.push({
          rule: "relation_endpoints_usable",
          severity: "error",
          message: `El concepto ${role} "${slug}" no existe.`,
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
 * El tipo debe existir. Con la 0014 el vocabulario de aristas es unico, asi que
 * ya no hay que comprobar ademas de quien es el tipo ni si el otro extremo lo
 * ha aceptado — eso era lo que la 0012 habia dejado en pie y lo que el trigger
 * `check_relation_domain` reimponia.
 */
const typeResolvable: Rule = {
  name: "relation_type_resolvable",
  appliesTo: ["create_relation", "edit_relation"],
  description: "El tipo de relacion debe existir.",
  async run(context) {
    const { db, proposal } = context;

    let typeCode: string;

    if (proposal.kind === "create_relation") {
      typeCode = parseCreateRelationPayload(proposal.payload).relationType;
    } else {
      const edited = parseEditRelationPayload(proposal.payload).relationType;
      // En una edicion el tipo es opcional: si no se toca, se arrastra.
      if (edited === undefined) return [];
      typeCode = edited;
    }

    const type = await findRelationTypeByCode(db, typeCode);
    if (type !== undefined) return [];

    const available = await db
      .selectFrom("relation_type")
      .select("code")
      .orderBy("code", "asc")
      .execute();

    return [
      {
        rule: "relation_type_resolvable",
        severity: "error",
        message: `El tipo de relacion "${typeCode}" no existe.`,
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

    const type = await findRelationTypeByCode(db, payload.relationType);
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
