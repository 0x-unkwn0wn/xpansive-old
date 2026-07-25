/**
 * Lectura del grafo de relaciones. Publico, como la de conceptos.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import type { EntityStatus } from "../../db/schema.js";
import { getDomainByCode } from "../../engine/concepts.js";
import {
  getDomainGraph,
  getRelationDetail,
  listRelationVersions,
  listRelations,
} from "../../engine/relations.js";
import { BadRequestError } from "../../lib/errors.js";
import { parsePositiveInt, requireUuid } from "../../lib/parse.js";
import { handler, pathParam } from "../middleware.js";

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
  "/domains/:code/relations",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    const limit = parsePositiveInt(req.query["limit"], 200, { max: 1000, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;
    const status = parseStatus(req.query["status"]);
    const type = optionalQuery(req.query["type"]);
    const concept = optionalQuery(req.query["concept"]);

    const result = await listRelations(db, domain.id, {
      limit,
      offset,
      ...(status !== undefined ? { status } : {}),
      ...(type !== undefined ? { type } : {}),
      ...(concept !== undefined ? { concept } : {}),
    });

    res.json({ domain: { code: domain.code, name: domain.name }, ...result });
  }),
);

/**
 * El grafo publicado completo en una respuesta: nodos y aristas. Es la forma que
 * consume la vista mapa, para no hacer una peticion por concepto.
 */
relationsRouter.get(
  "/domains/:code/graph",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    const graph = await getDomainGraph(db, domain.id);
    res.json({ domain: { code: domain.code, name: domain.name }, ...graph });
  }),
);

relationsRouter.get(
  "/domains/:code/relations/:id",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    const id = requireUuid(pathParam(req, "id"), "id");
    res.json(await getRelationDetail(db, domain.id, id));
  }),
);

relationsRouter.get(
  "/domains/:code/relations/:id/versions",
  handler(async (req, res) => {
    // El dominio se valida aunque no filtre: mantiene las URLs coherentes con
    // el resto y da 404 si el codigo no existe.
    await getDomainByCode(db, pathParam(req, "code"));
    const id = requireUuid(pathParam(req, "id"), "id");
    res.json({ items: await listRelationVersions(db, id) });
  }),
);
