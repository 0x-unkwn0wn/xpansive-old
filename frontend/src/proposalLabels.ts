/**
 * Vocabulario de las propuestas.
 *
 * Los verbos se escriben desde el lado de quien usa la aplicacion, no desde el
 * nombre del tipo en la base de datos: "Conectar dos conceptos" y no
 * "create_relation". El codigo tecnico se sigue mostrando donde ayuda a depurar,
 * pero nunca como unica etiqueta.
 */
import type { Proposal, ProposalKind, ProposalStatus } from "./api/types.js";

export const KIND_LABEL: Record<ProposalKind, string> = {
  create_concept: "Concepto nuevo",
  edit_concept: "Editar concepto",
  deprecate_concept: "Deprecar concepto",
  create_relation: "Conectar conceptos",
  edit_relation: "Reclasificar relación",
  deprecate_relation: "Desconectar conceptos",
  create_path: "Ruta nueva",
  edit_path: "Editar ruta",
};

export const STATUS_LABEL: Record<ProposalStatus, string> = {
  open: "abierta",
  validating: "validando",
  changes_requested: "cambios pedidos",
  approved: "aprobada",
  rejected: "rechazada",
  merged: "fusionada",
};
export const KIND_LABEL_EN: Record<ProposalKind, string> = {
  create_concept: "New concept", edit_concept: "Edit concept", deprecate_concept: "Deprecate concept",
  create_relation: "Connect concepts", edit_relation: "Reclassify relationship", deprecate_relation: "Disconnect concepts",
  create_path: "New path", edit_path: "Edit path",
};
export const STATUS_LABEL_EN: Record<ProposalStatus, string> = {
  open: "open", validating: "validating", changes_requested: "changes requested",
  approved: "approved", rejected: "rejected", merged: "merged",
};

/** Sobre que actua la propuesta, leyendolo del payload cuando hace falta. */
export function describeTarget(proposal: Proposal, locale: "es" | "en" = "es"): string {
  const payload = (proposal.payload ?? {}) as Record<string, unknown>;

  if (proposal.kind === "create_concept") {
    return String(payload["slug"] ?? payload["name"] ?? "—");
  }

  if (proposal.kind === "create_relation") {
    return `${String(payload["sourceSlug"])} ${String(payload["relationType"])} ${String(
      payload["targetSlug"],
    )}`;
  }
  if (proposal.kind === "create_path" || proposal.kind === "edit_path") {
    return String(payload["slug"] ?? payload["title"] ?? "—");
  }

  if (proposal.targetConceptSlug !== null) return proposal.targetConceptSlug;
  if (proposal.targetRelationId !== null) {
    // Una relacion no tiene slug; el trio se resuelve en el detalle.
    return locale === "en" ? "a relationship" : "una relación";
  }
  return "—";
}
