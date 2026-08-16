import type { Transaction } from "kysely";
import type { Database } from "../db/schema.js";
import { ConflictError } from "../lib/errors.js";
import { parsePathPayload } from "./pathPayload.js";
import { enqueueTranslation } from "../translation/jobs.js";
import { savePathPedagogy } from "./pathPedagogy.js";

export interface PathProposalForMerge {
  kind: "create_path" | "edit_path";
  payload: unknown;
  target_path_id: string | null;
  author_id: string;
}

export async function mergePath(trx: Transaction<Database>, proposal: PathProposalForMerge) {
  const payload = parsePathPayload(proposal.payload);
  let pathId = proposal.target_path_id;
  let fromVersionId: string | null = null;
  let versionNum = 1;
  if (proposal.kind === "create_path") {
    const domain = await trx.selectFrom("domain").select("id").where("code", "=", payload.domain).executeTakeFirstOrThrow();
    pathId = (await trx.insertInto("learning_path").values({ domain_id: domain.id, slug: payload.slug }).returning("id").executeTakeFirstOrThrow()).id;
  } else {
    if (pathId === null) throw new ConflictError("La propuesta de edicion no tiene ruta objetivo.");
    const current = await trx.selectFrom("learning_path_head as h").innerJoin("learning_path_version as v", "v.id", "h.current_version_id")
      .select(["h.current_version_id as id", "v.version_num as versionNum", "v.status as status"]).where("h.path_id", "=", pathId).forUpdate().executeTakeFirstOrThrow();
    fromVersionId = current.id;
    versionNum = current.versionNum + 1;
    if (current.status === "published") await trx.updateTable("learning_path_version").set({ status: "superseded" }).where("id", "=", current.id).execute();
  }
  const version = await trx.insertInto("learning_path_version").values({ path_id: pathId!, version_num: versionNum,
    title: payload.title, description: payload.description, difficulty: payload.difficulty,
    path_type: payload.type,
    estimated_minutes: payload.estimatedMinutes, prerequisites: payload.prerequisites,
    learning_outcome: payload.learningOutcome, selection_priority: payload.selection.priority, goal_codes: payload.selection.goalCodes, status: payload.status, created_by: proposal.author_id })
    .returning("id").executeTakeFirstOrThrow();
  await savePathPedagogy(trx, version.id, payload);
  const itemIds: string[][] = [];
  for (const block of payload.blocks) {
    const savedBlock = await trx.insertInto("learning_path_block").values({ path_version_id: version.id,
      position: block.position, title: block.title, intro: block.intro }).returning("id").executeTakeFirstOrThrow();
    const savedItems = await trx.insertInto("learning_path_block_concept").values(block.concepts.map((item, index) => ({
      learning_path_block_id: savedBlock.id, concept_id: item.conceptId, role: item.role,
      position: index + 1, context: item.context, required: item.required,
    }))).returning("id").execute();
    itemIds.push(savedItems.map((item) => item.id));
  }
  if (payload.edges.length > 0) await trx.insertInto("learning_path_edge").values(payload.edges.map((edge) => ({
    path_version_id: version.id,
    source_item_id: itemIds[edge.source.block - 1]![edge.source.item - 1]!,
    target_item_id: itemIds[edge.target.block - 1]![edge.target.item - 1]!,
    kind: edge.kind, required: edge.required, label: edge.label,
  }))).execute();
  await trx.insertInto("learning_path_head").values({ path_id: pathId!, current_version_id: version.id })
    .onConflict((oc) => oc.column("path_id").doUpdateSet({ current_version_id: version.id })).execute();
  await enqueueTranslation(trx, "learning_path", version.id);
  return { pathId: pathId!, slug: payload.slug, versionId: version.id, versionNum,
    fromVersionId, status: payload.status };
}
