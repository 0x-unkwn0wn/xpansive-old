/**
 * Forma del payload de las propuestas de relacion, y su parseo.
 *
 * Que se puede editar de una relacion y que no:
 *
 * Una version de relacion solo tiene cuatro cosas: origen, destino, tipo y
 * estado. De ellas, **origen y destino no se editan**: son el sujeto de la
 * afirmacion. Cambiar "QUIC requiere UDP" por "QUIC requiere IP" no es corregir
 * esa afirmacion, es hacer otra distinta, y la forma honesta de expresarlo es
 * deprecar la primera y crear la segunda para que la historia lo cuente.
 *
 * El **tipo si se edita**: "esto es `uses`, no `requires`" es una
 * reclasificacion legitima de la misma afirmacion sobre los mismos conceptos.
 *
 * De ahi que edit_relation solo acepte relationType y evidence.
 */
import { BadRequestError } from "../lib/errors.js";
import {
  asObject,
  optionalString,
  rejectUnknownKeys,
  requireSlug,
  requireString,
} from "../lib/parse.js";
import { parseEvidenceList, type EvidenceInput } from "./evidence.js";

export interface CreateRelationPayload {
  sourceSlug: string;
  relationType: string;
  targetSlug: string;
  evidence: EvidenceInput[];
}

export interface EditRelationPayload {
  relationType: string | undefined;
  /** Evidencia a ANADIR. La de la version vigente se arrastra siempre. */
  evidence: EvidenceInput[];
}

export interface DeprecateRelationPayload {
  reason: string;
}

export function parseCreateRelationPayload(raw: unknown): CreateRelationPayload {
  const payload = asObject(raw, "payload");

  // `domain`, `sourceDomain` y `targetDomain` desaparecieron con la 0014. Los
  // tres existian para desambiguar un slug entre dominios; con unicidad global
  // un slug ya identifica un concepto y solo uno.
  for (const obsolete of ["domain", "sourceDomain", "targetDomain"]) {
    if (obsolete in payload) {
      throw new BadRequestError(
        `"${obsolete}" ya no forma parte de una relacion: los conceptos son globales, ` +
          `asi que el slug basta para identificar cada extremo.`,
        { field: obsolete },
      );
    }
  }

  rejectUnknownKeys(
    payload,
    ["sourceSlug", "relationType", "targetSlug", "evidence"],
    "payload",
  );

  const sourceSlug = requireSlug(payload, "sourceSlug");
  const targetSlug = requireSlug(payload, "targetSlug");

  // Auto-relacion: se corta aqui, en la entrada, y no como regla de validacion.
  // Es un error de forma, no una incoherencia con el grafo: no depende del
  // estado y no hay nada que un revisor pueda valorar. El CHECK del DDL lo
  // vuelve a impedir como ultima linea de defensa.
  //
  // Vuelve a bastar el slug. La 0012 habia tenido que comparar el par
  // (dominio, slug) porque "cs/tcp" y "sec/tcp" eran conceptos distintos; con un
  // solo "tcp" posible, dos slugs iguales son el mismo concepto por definicion.
  if (sourceSlug === targetSlug) {
    throw new BadRequestError(
      "El origen y el destino de una relacion no pueden ser el mismo concepto.",
      { slug: sourceSlug },
    );
  }

  return {
    sourceSlug,
    relationType: requireString(payload, "relationType", { max: 60 }),
    targetSlug,
    evidence: parseEvidenceList(payload["evidence"]),
  };
}

export function parseEditRelationPayload(raw: unknown): EditRelationPayload {
  const payload = asObject(raw, "payload");

  for (const forbidden of ["sourceSlug", "targetSlug", "source", "target"]) {
    if (forbidden in payload) {
      throw new BadRequestError(
        "Los extremos de una relacion no se pueden cambiar: son el sujeto de la " +
          "afirmacion. Si la relacion correcta es otra, depreca esta y crea la nueva.",
        { field: forbidden },
      );
    }
  }
  for (const obsolete of ["domain", "sourceDomain", "targetDomain"]) {
    if (obsolete in payload) {
      throw new BadRequestError(
        `"${obsolete}" ya no forma parte de una relacion: los conceptos son globales.`,
        { field: obsolete },
      );
    }
  }

  rejectUnknownKeys(payload, ["relationType", "evidence"], "payload");

  const parsed: EditRelationPayload = {
    relationType: optionalString(payload, "relationType", { max: 60 }),
    evidence: parseEvidenceList(payload["evidence"]),
  };

  if (parsed.relationType === undefined && parsed.evidence.length === 0) {
    throw new BadRequestError(
      "Una propuesta de edicion debe cambiar algo: incluye relationType o evidence.",
    );
  }

  return parsed;
}

export function parseDeprecateRelationPayload(raw: unknown): DeprecateRelationPayload {
  const payload = asObject(raw, "payload");
  rejectUnknownKeys(payload, ["reason"], "payload");
  return { reason: requireString(payload, "reason", { min: 10, max: 2000 }) };
}
