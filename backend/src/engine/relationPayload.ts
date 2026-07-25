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
  domain: string;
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
  rejectUnknownKeys(
    payload,
    ["domain", "sourceSlug", "relationType", "targetSlug", "evidence"],
    "payload",
  );

  const sourceSlug = requireSlug(payload, "sourceSlug");
  const targetSlug = requireSlug(payload, "targetSlug");

  // Auto-relacion: se corta aqui, en la entrada, y no como regla de validacion.
  // Es un error de forma, no una incoherencia con el grafo: no depende del
  // estado y no hay nada que un revisor pueda valorar. El CHECK del DDL lo
  // vuelve a impedir como ultima linea de defensa.
  if (sourceSlug === targetSlug) {
    throw new BadRequestError(
      "El origen y el destino de una relacion no pueden ser el mismo concepto.",
      { slug: sourceSlug },
    );
  }

  return {
    domain: requireString(payload, "domain", { max: 40 }),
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
  if ("domain" in payload) {
    throw new BadRequestError("Una relacion no puede cambiar de dominio.");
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
