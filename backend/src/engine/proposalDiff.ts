import type { Kysely } from "kysely";
import type { Database, ProposalKind } from "../db/schema.js";
import { parseCreateConceptPayload, parseEditConceptPayload } from "./conceptPayload.js";
import { parsePathPayload } from "./pathPayload.js";
import { loadPathPedagogy } from "./pathPedagogy.js";
import { parseCreateRelationPayload, parseEditRelationPayload } from "./relationPayload.js";
import type { EvidenceInput } from "./evidence.js";
import { resolveBody } from "../content/contentStore.js";
import { ConflictError } from "../lib/errors.js";

/**
 * Presente solo en el cambio que describe una relacion (crearla, cambiar su
 * tipo o retirarla). El texto de `before`/`after` ya cuenta la historia para
 * quien lee, pero esta pensado para leerse, no para interpretarse: un cliente
 * que quiera dibujar el trazo real del tipo -el mismo cable de la ficha y el
 * mapa- necesitaria adivinarlo de una cadena formateada. Aqui va ya resuelto.
 */
export interface ProposalDiffRelation {
  sourceSlug: string;
  targetSlug: string;
  /** null cuando la relacion todavia no existe (creacion). */
  beforeTypeCode: string | null;
  /** null cuando la relacion deja de existir; no ocurre hoy (retirar es un
      cambio de estado, no de tipo) pero el contrato no lo descarta. */
  afterTypeCode: string | null;
}
export interface ProposalDiffChange {
  field: string;
  label: string;
  before: string | string[] | null;
  after: string | string[] | null;
  relation?: ProposalDiffRelation;
}
export interface ProposalDiff {
  summary: string;
  changes: ProposalDiffChange[];
}
export interface ProposalVersionState {
  baseVersionId: string | null;
  baseVersionNum: number | null;
  currentVersionId: string | null;
  currentVersionNum: number | null;
  isStale: boolean;
}

interface DiffProposal {
  kind: ProposalKind; payload: unknown; baseVersionId: string | null;
  targetConceptId: string | null; targetRelationId: string | null; targetPathId: string | null;
  contentLocale: "es" | "en";
}

function change(changes: ProposalDiffChange[], field: string, label: string, before: ProposalDiffChange["before"], after: ProposalDiffChange["after"], relation?: ProposalDiffRelation): void {
  if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field, label, before, after, relation });
}
function evidenceLabel(item: EvidenceInput): string { return item.kind === "new" ? item.source.title : `Fuente existente ${item.sourceId}`; }

async function versionState(db: Kysely<Database>, proposal: DiffProposal): Promise<ProposalVersionState> {
  let table: "concept_version" | "relation_version" | "learning_path_version" | null = null;
  let headTable: "concept_head" | "relation_head" | "learning_path_head" | null = null;
  let targetColumn: "concept_id" | "relation_id" | "path_id" | null = null;
  let target: string | null = null;
  if (proposal.targetConceptId) { table = "concept_version"; headTable = "concept_head"; targetColumn = "concept_id"; target = proposal.targetConceptId; }
  else if (proposal.targetRelationId) { table = "relation_version"; headTable = "relation_head"; targetColumn = "relation_id"; target = proposal.targetRelationId; }
  else if (proposal.targetPathId) { table = "learning_path_version"; headTable = "learning_path_head"; targetColumn = "path_id"; target = proposal.targetPathId; }
  if (!table || !headTable || !targetColumn || !target) return { baseVersionId: null, baseVersionNum: null, currentVersionId: null, currentVersionNum: null, isStale: false };
  const head = await db.selectFrom(headTable).select("current_version_id").where(targetColumn, "=", target).executeTakeFirst();
  const currentVersionId = head?.current_version_id ?? null;
  const [base, current] = await Promise.all([
    proposal.baseVersionId ? db.selectFrom(table).select("version_num").where("id", "=", proposal.baseVersionId).executeTakeFirst() : undefined,
    currentVersionId ? db.selectFrom(table).select("version_num").where("id", "=", currentVersionId).executeTakeFirst() : undefined,
  ]);
  return { baseVersionId: proposal.baseVersionId, baseVersionNum: base?.version_num ?? null,
    currentVersionId, currentVersionNum: current?.version_num ?? null,
    isStale: proposal.baseVersionId !== null && proposal.baseVersionId !== currentVersionId };
}

async function conceptDiff(db: Kysely<Database>, proposal: DiffProposal, changes: ProposalDiffChange[]): Promise<void> {
  if (proposal.kind === "create_concept") {
    const p = parseCreateConceptPayload(proposal.payload);
    change(changes, "name", "Nombre", null, p.name); change(changes, "kind", "Clasificacion", null, p.kind);
    change(changes, "aliases", "Alias", null, p.aliases); change(changes, "summary", "Resumen", null, p.summary);
    change(changes, "body", "Contenido", null, p.body ?? null); change(changes, "evidence", "Fuentes", null, p.evidence.map(evidenceLabel)); return;
  }
  const base = await db.selectFrom("concept_version as v").leftJoin("concept_kind as k", "k.id", "v.kind_id")
    .select(["v.name", "v.aliases", "v.summary", "v.body", "v.content_hash", "v.status", "k.code as kind"])
    .where("v.id", "=", proposal.baseVersionId!).executeTakeFirstOrThrow();
  if (proposal.kind === "deprecate_concept") { change(changes, "status", "Estado", base.status, "deprecated"); return; }
  const p = parseEditConceptPayload(proposal.payload);
  const canonicalBody = await resolveBody(db, base.body, base.content_hash);
  const localized = proposal.contentLocale === "en"
    ? await db.selectFrom("concept_version_translation")
        .select(["name", "aliases", "summary", "body"])
        .where("concept_version_id", "=", proposal.baseVersionId!)
        .where("locale", "=", "en").executeTakeFirst()
    : undefined;
  if (proposal.contentLocale === "en" && localized === undefined) {
    throw new ConflictError("La propuesta inglesa no tiene una traducción base inglesa que comparar.");
  }
  const before = localized ?? { name: base.name, aliases: base.aliases, summary: base.summary, body: canonicalBody };
  change(changes, "name", "Nombre", before.name, p.name ?? before.name); change(changes, "kind", "Clasificacion", base.kind, p.kind ?? base.kind);
  change(changes, "aliases", "Alias", before.aliases, p.aliases ?? before.aliases); change(changes, "summary", "Resumen", before.summary, p.summary ?? before.summary);
  change(changes, "body", "Contenido", before.body, p.body ?? before.body);
  if (p.evidence.length) change(changes, "evidence", "Fuentes añadidas", null, p.evidence.map(evidenceLabel));
}

async function relationDiff(db: Kysely<Database>, proposal: DiffProposal, changes: ProposalDiffChange[]): Promise<void> {
  if (proposal.kind === "create_relation") { const p = parseCreateRelationPayload(proposal.payload);
    change(changes, "relation", "Relacion", null, `${p.sourceSlug} —${p.relationType}→ ${p.targetSlug}`,
      { sourceSlug: p.sourceSlug, targetSlug: p.targetSlug, beforeTypeCode: null, afterTypeCode: p.relationType });
    if (p.evidence.length) change(changes, "evidence", "Fuentes", null, p.evidence.map(evidenceLabel)); return; }
  // Los extremos no se editan (relationPayload.ts), asi que un slug de origen y
  // destino describe la relacion entera sin importar que campo cambie despues.
  const base = await db.selectFrom("relation_version as v")
    .innerJoin("relation_type as t", "t.id", "v.relation_type_id")
    .innerJoin("concept as sc", "sc.id", "v.source_concept_id")
    .innerJoin("concept as tc", "tc.id", "v.target_concept_id")
    .select(["t.code as type", "v.status", "sc.slug as sourceSlug", "tc.slug as targetSlug"])
    .where("v.id", "=", proposal.baseVersionId!).executeTakeFirstOrThrow();
  if (proposal.kind === "deprecate_relation") {
    change(changes, "status", "Estado", base.status, "deprecated",
      { sourceSlug: base.sourceSlug, targetSlug: base.targetSlug, beforeTypeCode: base.type, afterTypeCode: base.type });
    return;
  }
  const p = parseEditRelationPayload(proposal.payload);
  change(changes, "relationType", "Tipo de relacion", base.type, p.relationType ?? base.type,
    { sourceSlug: base.sourceSlug, targetSlug: base.targetSlug, beforeTypeCode: base.type, afterTypeCode: p.relationType ?? base.type });
  if (p.evidence.length) change(changes, "evidence", "Fuentes añadidas", null, p.evidence.map(evidenceLabel));
}

async function routeDiff(db: Kysely<Database>, proposal: DiffProposal, changes: ProposalDiffChange[]): Promise<void> {
  const p = parsePathPayload(proposal.payload);
  const describe = async (versionId: string): Promise<string[]> => {
    const rows = await db.selectFrom("learning_path_block as b").leftJoin("learning_path_block_concept as bc", "bc.learning_path_block_id", "b.id")
      .leftJoin("concept as c", "c.id", "bc.concept_id").select(["b.position", "b.title", "b.intro", "bc.position as conceptPosition", "bc.role", "bc.context", "bc.required", "c.slug"])
      .where("b.path_version_id", "=", versionId).orderBy("b.position").orderBy("bc.position").execute();
    const blocks = new Map<number, { title: string; intro: string; concepts: string[] }>();
    for (const row of rows) { const b = blocks.get(row.position) ?? { title: row.title, intro: row.intro, concepts: [] };
      if (row.slug) b.concepts.push(`${row.slug}${row.role === "support" ? " (apoyo)" : ""}${row.required === false ? " (opcional)" : ""}${row.context ? `: ${row.context}` : ""}`); blocks.set(row.position, b); }
    return [...blocks.entries()].map(([position, b]) => `${position}. ${b.title} — ${b.concepts.join(", ")}${b.intro ? `\n${b.intro}` : ""}`);
  };
  const conceptIds = [...new Set([...p.blocks.flatMap((b) => b.concepts.map((c) => c.conceptId)), ...p.prerequisiteConcepts.map((item) => item.conceptId), ...p.outcomes.map((item) => item.conceptId), ...p.objectives.flatMap((item) => item.conceptIds)])];
  const concepts = conceptIds.length ? await db.selectFrom("concept").select(["id", "slug"]).where("id", "in", conceptIds).execute() : [];
  const slugById = new Map(concepts.map((c) => [c.id, c.slug]));
  const afterBlocks = p.blocks.map((b) => `${b.position}. ${b.title} — ${b.concepts.map((c) => `${slugById.get(c.conceptId) ?? c.conceptId}${c.role === "support" ? " (apoyo)" : ""}${c.required === false ? " (opcional)" : ""}${c.context ? `: ${c.context}` : ""}`).join(", ")}${b.intro ? `\n${b.intro}` : ""}`);
  const afterPrerequisites = p.prerequisiteConcepts.map((item) => `${slugById.get(item.conceptId) ?? item.conceptId} (${item.required ? "obligatorio" : "recomendado"})`);
  const afterObjectives = p.objectives.map((item) => `${item.code}: ${item.title} — ${item.conceptIds.map((id) => slugById.get(id) ?? id).join(", ")}`);
  const afterOutcomes = p.outcomes.map((item) => `${slugById.get(item.conceptId) ?? item.conceptId}: ${item.proficiency}`);
  const afterSelection = [`prioridad ${p.selection.priority}`, `objetivos: ${p.selection.goalCodes.join(", ") || "general"}`];
  const afterAlternatives = p.alternatives.map((item) => `${item.pathId}: ${item.relationship} [${item.goalCodes.join(", ") || "general"}] — ${item.rationale}`);
  if (!proposal.baseVersionId) { change(changes, "title", "Titulo", null, p.title); change(changes, "description", "Descripcion", null, p.description); change(changes, "difficulty", "Nivel", null, p.difficulty); change(changes, "type", "Tipo editorial", null, p.type); change(changes, "estimatedMinutes", "Duracion estimada", null, `${p.estimatedMinutes} min`); change(changes, "prerequisites", "Requisitos", null, p.prerequisites); change(changes, "learningOutcome", "Resultado esperado", null, p.learningOutcome); change(changes, "prerequisiteConcepts", "Prerrequisitos estructurados", null, afterPrerequisites); change(changes, "objectives", "Objetivos estructurados", null, afterObjectives); change(changes, "outcomes", "Resultados por concepto", null, afterOutcomes); change(changes, "selection", "Criterios de selección", null, afterSelection); change(changes, "alternatives", "Alternativas", null, afterAlternatives); change(changes, "status", "Estado", null, p.status); change(changes, "blocks", "Bloques", null, afterBlocks); return; }
  const base = await db.selectFrom("learning_path_version").select(["title", "description", "difficulty", "path_type", "estimated_minutes", "prerequisites", "learning_outcome", "status"]).where("id", "=", proposal.baseVersionId).executeTakeFirstOrThrow();
  change(changes, "title", "Titulo", base.title, p.title); change(changes, "description", "Descripcion", base.description, p.description); change(changes, "status", "Estado", base.status, p.status);
  change(changes, "difficulty", "Nivel", base.difficulty, p.difficulty); change(changes, "type", "Tipo editorial", base.path_type, p.type); change(changes, "estimatedMinutes", "Duracion estimada", `${base.estimated_minutes} min`, `${p.estimatedMinutes} min`); change(changes, "prerequisites", "Requisitos", base.prerequisites, p.prerequisites); change(changes, "learningOutcome", "Resultado esperado", base.learning_outcome, p.learningOutcome);
  const previous = await loadPathPedagogy(db, proposal.baseVersionId);
  change(changes, "prerequisiteConcepts", "Prerrequisitos estructurados", previous.prerequisiteConcepts.map((item) => `${item.slug} (${item.required ? "obligatorio" : "recomendado"})`), afterPrerequisites);
  change(changes, "objectives", "Objetivos estructurados", previous.objectives.map((item) => `${item.code}: ${item.title} — ${item.concepts.map((concept) => concept.slug).join(", ")}`), afterObjectives);
  change(changes, "outcomes", "Resultados por concepto", previous.outcomes.map((item) => `${item.slug}: ${item.proficiency}`), afterOutcomes);
  change(changes, "selection", "Criterios de selección", [`prioridad ${previous.selection.priority}`, `objetivos: ${previous.selection.goalCodes.join(", ") || "general"}`], afterSelection);
  change(changes, "alternatives", "Alternativas", previous.alternatives.map((item) => `${item.slug}: ${item.relationship} [${item.goalCodes.join(", ") || "general"}] — ${item.rationale}`), afterAlternatives);
  change(changes, "blocks", "Bloques y conceptos", await describe(proposal.baseVersionId), afterBlocks);
}

export async function buildProposalPresentation(db: Kysely<Database>, proposal: DiffProposal): Promise<{ diff: ProposalDiff; versionState: ProposalVersionState }> {
  const changes: ProposalDiffChange[] = [];
  if (proposal.kind.endsWith("_concept")) await conceptDiff(db, proposal, changes);
  else if (proposal.kind.endsWith("_relation")) await relationDiff(db, proposal, changes);
  else await routeDiff(db, proposal, changes);
  return { diff: { summary: changes.length === 1 ? `Cambia ${changes[0]!.label.toLowerCase()}.` : `${changes.length} cambios propuestos.`, changes }, versionState: await versionState(db, proposal) };
}
