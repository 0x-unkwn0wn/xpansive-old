/**
 * Lectura del grafo de relaciones. Publico, como la de conceptos, y global desde
 * la 0014: hay un solo grafo porque hay un solo catalogo.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import type { EntityStatus } from "../../db/schema.js";
import {
  getGraph,
  getRelationDetail,
  listRelationVersions,
  listRelations,
} from "../../engine/relations.js";
import { BadRequestError } from "../../lib/errors.js";
import { parsePositiveInt, requireUuid } from "../../lib/parse.js";
import { handler, pathParam, requireUser } from "../middleware.js";
import { localeFromRequest } from "../../translation/locale.js";

export const relationsRouter = Router();

const READABLE_STATUSES: readonly EntityStatus[] = ["published", "deprecated"];

function parseStatus(raw: unknown): EntityStatus | undefined {
  if (raw === undefined || raw === "") return "published";
  if (raw === "all") return undefined;
  if (typeof raw === "string" && (READABLE_STATUSES as readonly string[]).includes(raw)) {
    return raw as EntityStatus;
  }
  throw new BadRequestError(
    `"status" debe ser uno de: ${READABLE_STATUSES.join(", ")}, all.`,
    { received: raw },
  );
}

function optionalQuery(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

relationsRouter.get(
  "/relations",
  handler(async (req, res) => {
    const limit = parsePositiveInt(req.query["limit"], 200, { max: 1000, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;
    const status = parseStatus(req.query["status"]);
    const type = optionalQuery(req.query["type"]);
    const concept = optionalQuery(req.query["concept"]);

    res.json(
      await listRelations(db, {
        limit,
        offset,
        ...(status !== undefined ? { status } : {}),
        ...(type !== undefined ? { type } : {}),
        ...(concept !== undefined ? { concept } : {}),
      }),
    );
  }),
);

/**
 * El grafo publicado completo en una respuesta: nodos y aristas. Es la forma que
 * consume la vista mapa, para no hacer una peticion por concepto.
 */
relationsRouter.get(
  "/graph",
  handler(async (req, res) => {
    const knowledgeSpace = typeof req.query["knowledgeSpace"] === "string" ? req.query["knowledgeSpace"] : undefined;
    res.json(await getGraph(db, localeFromRequest(req), knowledgeSpace));
  }),
);

relationsRouter.get(
  "/relations/:id",
  handler(async (req, res) => {
    res.json(await getRelationDetail(db, requireUuid(pathParam(req, "id"), "id")));
  }),
);

relationsRouter.get(
  "/relations/:id/versions",
  handler(async (req, res) => {
    requireUser(req);
    const id = requireUuid(pathParam(req, "id"), "id");
    res.json({ items: await listRelationVersions(db, id) });
  }),
);
