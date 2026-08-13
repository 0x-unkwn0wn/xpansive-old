/**
 * Flujo de propuestas: crear, listar, consultar, actualizar, revalidar, revisar
 * y fusionar. Todo lo que escribe exige sesion (`requireUser`): cookie de
 * sesion o token personal `Authorization: Bearer xp_pat_...`.
 */
import { Router } from "express";
import type { ProposalKind, ProposalStatus, ReviewDecision } from "../../db/schema.js";
import { mergeProposal } from "../../engine/merge.js";
import {
  SUPPORTED_PROPOSAL_KINDS,
  createProposal,
  getProposalDetail,
  listProposals,
  updateProposalPayload,
  rebaseProposal,
  validateProposal,
} from "../../engine/proposals.js";
import { submitReview } from "../../engine/reviews.js";
import { BadRequestError } from "../../lib/errors.js";
import {
  asObject,
  optionalString,
  parsePositiveInt,
  rejectUnknownKeys,
  requireEnum,
  requireString,
  requireUuid,
} from "../../lib/parse.js";
import { handler, pathParam, requireUser } from "../middleware.js";

export const proposalsRouter = Router();

const PROPOSAL_STATUSES = [
  "open",
  "validating",
  "changes_requested",
  "approved",
  "rejected",
  "merged",
] as const satisfies readonly ProposalStatus[];

const REVIEW_DECISIONS = [
  "approve",
  "request_changes",
  "reject",
] as const satisfies readonly ReviewDecision[];

proposalsRouter.post(
  "/proposals",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const body = asObject(req.body, "body");

    const kind = requireEnum(body, "kind", SUPPORTED_PROPOSAL_KINDS);
    if (body["payload"] === undefined) {
      throw new BadRequestError('"payload" es obligatorio.');
    }

    // Una relacion no tiene slug, asi que se puede senalar por su id o por el
    // trio origen/tipo/destino, que es como se nombra en lenguaje humano.
    const rawTarget = body["target"];
    const targetTriple =
      rawTarget === undefined || rawTarget === null
        ? undefined
        : (() => {
            const target = asObject(rawTarget, "target");
            rejectUnknownKeys(
              target,
              ["sourceSlug", "relationType", "targetSlug"],
              "target",
            );
            return {
              sourceSlug: requireString(target, "sourceSlug", { max: 120 }),
              relationType: requireString(target, "relationType", { max: 60 }),
              targetSlug: requireString(target, "targetSlug", { max: 120 }),
            };
          })();

    const rawRelationId = body["targetRelationId"];
    const parsedPayload = body["payload"];
    const contentLocale = kind === "edit_concept" && typeof parsedPayload === "object" && parsedPayload !== null
      ? (parsedPayload as Record<string, unknown>)["locale"]
      : "es";
    if (contentLocale !== "es" && contentLocale !== "en") {
      throw new BadRequestError('Las propuestas de edicion deben indicar payload.locale como "es" o "en".');
    }
    const proposal = await createProposal(actor, {
      kind,
      payload: parsedPayload,
      contentLocale,
      targetSlug: optionalString(body, "targetSlug", { max: 120 }),
      targetPathSlug: optionalString(body, "targetPathSlug", { max: 120 }),
      targetRelationId:
        rawRelationId === undefined || rawRelationId === null
          ? undefined
          : requireUuid(rawRelationId, "targetRelationId"),
      targetTriple,
    });

    // 201 con el informe de validacion ya dentro: el autor sabe al instante si
    // su propuesta puede avanzar o si tiene que corregir algo.
    res.status(201).json(proposal);
  }),
);

proposalsRouter.get(
  "/proposals",
  handler(async (req, res) => {
    requireUser(req);
    const limit = parsePositiveInt(req.query["limit"], 50, { max: 200, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;

    const status = req.query["status"];
    if (status !== undefined && status !== "" &&
        !(PROPOSAL_STATUSES as readonly unknown[]).includes(status)) {
      throw new BadRequestError(
        `"status" debe ser uno de: ${PROPOSAL_STATUSES.join(", ")}.`,
        { received: status },
      );
    }

    const kind = req.query["kind"];
    if (kind !== undefined && kind !== "" &&
        !(SUPPORTED_PROPOSAL_KINDS as readonly unknown[]).includes(kind)) {
      throw new BadRequestError(
        `"kind" debe ser uno de: ${SUPPORTED_PROPOSAL_KINDS.join(", ")}.`,
        { received: kind },
      );
    }

    const author = req.query["author"];

    res.json(
      await listProposals({
        limit,
        offset,
        status: status === undefined || status === "" ? undefined : (status as ProposalStatus),
        kind: kind === undefined || kind === "" ? undefined : (kind as ProposalKind),
        authorUsername:
          typeof author === "string" && author !== "" ? author : undefined,
      }),
    );
  }),
);

proposalsRouter.get(
  "/proposals/:id",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const id = requireUuid(pathParam(req, "id"), "id");
    res.json(await getProposalDetail(id, actor));
  }),
);

/** El autor corrige su propuesta: vuelve a `open` y se revalida sola. */
proposalsRouter.patch(
  "/proposals/:id",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const id = requireUuid(pathParam(req, "id"), "id");
    const body = asObject(req.body, "body");

    if (body["payload"] === undefined) {
      throw new BadRequestError('"payload" es obligatorio.');
    }

    res.json(await updateProposalPayload(id, actor, body["payload"]));
  }),
);

/**
 * Revalidacion manual. Util porque un informe puede quedarse rancio: el grafo
 * cambia con cada merge de otra propuesta.
 *
 * Exige sesion aunque no cambie el grafo: reescribe `validation_report` y hace
 * trabajar al motor. Consultar el informe guardado es lo que se hace sin cuenta,
 * leyendo la propuesta.
 */
proposalsRouter.post(
  "/proposals/:id/validate",
  handler(async (req, res) => {
    requireUser(req);
    const id = requireUuid(pathParam(req, "id"), "id");
    const report = await validateProposal(id);
    res.json({ report, proposal: await getProposalDetail(id, req.currentUser ?? null) });
  }),
);

proposalsRouter.post(
  "/proposals/:id/rebase",
  handler(async (req, res) => {
    res.json(await rebaseProposal(requireUuid(pathParam(req, "id"), "id"), requireUser(req)));
  }),
);

proposalsRouter.post(
  "/proposals/:id/reviews",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const id = requireUuid(pathParam(req, "id"), "id");
    const body = asObject(req.body, "body");

    res.status(201).json(
      await submitReview(id, actor, {
        decision: requireEnum(body, "decision", REVIEW_DECISIONS),
        comment: optionalString(body, "comment", { max: 5000 }),
      }),
    );
  }),
);

/**
 * Merge. Revalida dentro de la transaccion y responde 422 con el informe si el
 * grafo cambio desde la aprobacion.
 */
proposalsRouter.post(
  "/proposals/:id/merge",
  handler(async (req, res) => {
    const actor = requireUser(req);
    const id = requireUuid(pathParam(req, "id"), "id");
    res.json(await mergeProposal(id, actor));
  }),
);
