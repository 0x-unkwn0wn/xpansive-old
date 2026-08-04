import type { Rule } from "../types.js";
import { parsePathPayload } from "../../engine/pathPayload.js";

export const pathRules: readonly Rule[] = [{
  name: "path_is_publishable",
  appliesTo: ["create_path", "edit_path"],
  description: "Comprueba identidad, estructura editorial y conceptos de una ruta completa.",
  async run({ db, proposal }) {
    const payload = parsePathPayload(proposal.payload);
    const errors: Array<{ rule: string; severity: "error"; message: string; context?: Record<string, unknown> }> = [];
    const domain = await db.selectFrom("domain").select("id").where("code", "=", payload.domain).executeTakeFirst();
    if (domain === undefined) errors.push({ rule: "path_is_publishable", severity: "error", message: `No existe el dominio "${payload.domain}".` });
    const sameSlug = await db.selectFrom("learning_path").select("id").where("slug", "=", payload.slug).executeTakeFirst();
    if (proposal.kind === "create_path" && sameSlug !== undefined) errors.push({ rule: "path_is_publishable", severity: "error", message: `Ya existe una ruta con slug "${payload.slug}".` });
    if (proposal.kind === "edit_path" && (proposal.targetPathId == null || sameSlug?.id !== proposal.targetPathId)) errors.push({ rule: "path_is_publishable", severity: "error", message: "La identidad de la ruta propuesta no coincide con el objetivo." });
    if (payload.blocks.length === 0) errors.push({ rule: "path_is_publishable", severity: "error", message: "Una ruta necesita al menos un bloque." });
    for (const block of payload.blocks) {
      const words = block.intro.trim().split(/\s+/).filter(Boolean).length;
      if (words > 120) errors.push({ rule: "path_is_publishable", severity: "error", message: `El bloque ${block.position} supera 120 palabras.` });
      if (block.concepts.length === 0 || !block.concepts.some((item) => item.role === "primary")) errors.push({ rule: "path_is_publishable", severity: "error", message: `El bloque ${block.position} necesita al menos un concepto primary.` });
      if (new Set(block.concepts.map((item) => item.conceptId)).size !== block.concepts.length) errors.push({ rule: "path_is_publishable", severity: "error", message: `El bloque ${block.position} repite un concepto.` });
    }
    const ids = [...new Set(payload.blocks.flatMap((block) => block.concepts.map((item) => item.conceptId)))];
    if (ids.length > 0) {
      const found = await db.selectFrom("concept as c").innerJoin("concept_head as h", "h.concept_id", "c.id")
        .innerJoin("concept_version as v", "v.id", "h.current_version_id").select("c.id").where("c.id", "in", ids)
        .where("v.status", "=", "published").execute();
      const present = new Set(found.map((item) => item.id));
      const missing = ids.filter((id) => !present.has(id));
      if (missing.length > 0) errors.push({ rule: "path_is_publishable", severity: "error", message: "La ruta referencia conceptos inexistentes o no publicados.", context: { conceptIds: missing } });
    }
    return errors;
  },
}];
