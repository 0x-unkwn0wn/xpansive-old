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
    const routeIds = [...new Set(payload.blocks.flatMap((block) => block.concepts.map((item) => item.conceptId)))];
    const prerequisiteIds = payload.prerequisiteConcepts.map((item) => item.conceptId);
    const objectiveIds = payload.objectives.flatMap((item) => item.conceptIds);
    const outcomeIds = payload.outcomes.map((item) => item.conceptId);
    if (new Set(prerequisiteIds).size !== prerequisiteIds.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Los prerrequisitos estructurados no admiten conceptos duplicados." });
    if (new Set(payload.objectives.map((item) => item.code)).size !== payload.objectives.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Los códigos de objetivo deben ser únicos dentro de la ruta." });
    if (payload.objectives.some((item) => new Set(item.conceptIds).size !== item.conceptIds.length)) errors.push({ rule: "path_is_publishable", severity: "error", message: "Un objetivo no puede cubrir dos veces el mismo concepto." });
    if (new Set(outcomeIds).size !== outcomeIds.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Los resultados no admiten conceptos duplicados." });
    const outsideRoute = [...new Set([...objectiveIds, ...outcomeIds].filter((id) => !routeIds.includes(id)))];
    if (outsideRoute.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Los objetivos y resultados sólo pueden referirse a conceptos incluidos en la ruta.", context: { conceptIds: outsideRoute } });
    const uncoveredOutcomes = routeIds.filter((id) => !outcomeIds.includes(id));
    if (payload.status === "published" && payload.outcomes.length > 0 && uncoveredOutcomes.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Una ruta publicada con resultados estructurados debe declarar el nivel alcanzado para todos sus conceptos.", context: { conceptIds: uncoveredOutcomes } });
    const alternativeIds = payload.alternatives.map((item) => item.pathId);
    if (new Set(alternativeIds).size !== alternativeIds.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Una ruta alternativa sólo puede declararse una vez." });
    if (proposal.targetPathId != null && alternativeIds.includes(proposal.targetPathId)) errors.push({ rule: "path_is_publishable", severity: "error", message: "Una ruta no puede ser alternativa de sí misma." });
    if (alternativeIds.length) {
      const foundAlternatives = await db.selectFrom("learning_path as p").innerJoin("learning_path_head as h", "h.path_id", "p.id").innerJoin("learning_path_version as v", "v.id", "h.current_version_id").select("p.id").where("p.id", "in", alternativeIds).where("v.status", "=", "published").execute();
      const foundIds = new Set(foundAlternatives.map((item) => item.id));
      const missingAlternatives = alternativeIds.filter((id) => !foundIds.has(id));
      if (missingAlternatives.length) errors.push({ rule: "path_is_publishable", severity: "error", message: "Las alternativas deben ser rutas publicadas existentes.", context: { pathIds: missingAlternatives } });
    }
    const ids = [...new Set([...routeIds, ...prerequisiteIds, ...objectiveIds, ...outcomeIds])];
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
