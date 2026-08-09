/**
 * Revision humana de propuestas.
 *
 * Una sola aprobacion basta para pasar a `approved` en el MVP. Si algun dia se
 * quiere exigir N aprobaciones, este es el unico sitio que cambia: el merge solo
 * mira que el estado sea `approved`.
 */
import type { Kysely } from "kysely";
import { db as defaultDb } from "../db/client.js";
import type { Database, ProposalStatus, ReviewDecision } from "../db/schema.js";
import { ConflictError, NotFoundError } from "../lib/errors.js";
import type { ValidationReport } from "../validation/types.js";
import {
  getProposalDetail,
  reportAllowsProgress,
  type ProposalDetail,
} from "./proposals.js";
import { assertCanReview, assertNotSelfReview, type CurrentUser } from "./users.js";
import { buildProposalPresentation } from "./proposalDiff.js";

/** Estados desde los que una propuesta admite revision. */
const REVIEWABLE: readonly ProposalStatus[] = ["open", "changes_requested", "approved"];

const STATUS_AFTER: Record<ReviewDecision, ProposalStatus> = {
  approve: "approved",
  request_changes: "changes_requested",
  reject: "rejected",
};

export interface SubmitReviewInput {
  decision: ReviewDecision;
  comment: string | undefined;
}

export async function submitReview(
  proposalId: string,
  actor: CurrentUser,
  input: SubmitReviewInput,
  database: Kysely<Database> = defaultDb,
): Promise<ProposalDetail> {
  assertCanReview(actor);

  await database.transaction().execute(async (trx) => {
    const proposal = await trx
      .selectFrom("proposal")
      .select(["id", "author_id", "status", "validation_report", "kind", "payload",
        "target_concept_id", "target_relation_id", "target_path_id", "base_version_id", "content_locale"])
      .where("id", "=", proposalId)
      .forUpdate()
      .executeTakeFirst();

    // 404 y no 409: que la propuesta no exista no es un choque con el estado,
    // es que el recurso no esta. Es la misma condicion que en getProposalDetail
    // y validateProposal, y debe dar el mismo codigo.
    if (proposal === undefined) {
      throw new NotFoundError(`No existe la propuesta ${proposalId}.`);
    }

    assertNotSelfReview(actor, proposal.author_id);

    if (!REVIEWABLE.includes(proposal.status)) {
      throw new ConflictError(
        `Una propuesta en estado "${proposal.status}" ya no admite revisiones.`,
        { status: proposal.status, reviewableFrom: REVIEWABLE },
      );
    }

    // Un error de validacion bloquea el paso a revision humana. Rechazar si se
    // considera irrecuperable sigue permitido: no tiene sentido obligar a
    // arreglar algo que se va a descartar.
    const report = proposal.validation_report as ValidationReport | null;
    const presentation = await buildProposalPresentation(trx, {
      kind: proposal.kind, payload: proposal.payload, baseVersionId: proposal.base_version_id,
      targetConceptId: proposal.target_concept_id, targetRelationId: proposal.target_relation_id,
      targetPathId: proposal.target_path_id, contentLocale: proposal.content_locale,
    });
    if (input.decision !== "reject" && presentation.versionState.isStale) {
      throw new ConflictError("La propuesta esta obsoleta y no puede aprobarse hasta actualizarla.", { ...presentation.versionState });
    }
    if (input.decision !== "reject" && !reportAllowsProgress(report)) {
      throw new ConflictError(
        "La validacion automatica encontro errores: la propuesta no puede aprobarse " +
          "hasta que el autor los corrija.",
        { errorCount: report?.errorCount ?? null },
      );
    }

    // UNIQUE (proposal_id, reviewer_id) permite una sola fila por revisor. Un
    // revisor que pidio cambios y luego quiere aprobar actualiza su decision:
    // review no es estado del grafo, asi que sobrescribirla es legitimo.
    await trx
      .insertInto("review")
      .values({
        proposal_id: proposalId,
        reviewer_id: actor.id,
        decision: input.decision,
        comment: input.comment ?? null,
      })
      .onConflict((oc) =>
        oc.columns(["proposal_id", "reviewer_id"]).doUpdateSet({
          decision: input.decision,
          comment: input.comment ?? null,
        }),
      )
      .execute();

    await trx
      .updateTable("proposal")
      .set({ status: STATUS_AFTER[input.decision] })
      .where("id", "=", proposalId)
      .execute();
  });

  return getProposalDetail(proposalId, actor, database);
}
