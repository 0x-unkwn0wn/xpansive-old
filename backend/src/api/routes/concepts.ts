/**
 * Lectura del grafo de conceptos. Publico: explorar no exige identidad.
 *
 * Todo sale del estado vigente (concept_head -> concept_version). Las relaciones
 * incidentes de un concepto las sirve `getConceptDetail`, que las resuelve con
 * la etiqueta del tipo inverso cuando la arista entra.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import {
  getConceptDetail,
  getDomainByCode,
  listConceptVersions,
  listConcepts,
} from "../../engine/concepts.js";
import type { EntityStatus } from "../../db/schema.js";
import { BadRequestError } from "../../lib/errors.js";
import { parsePositiveInt } from "../../lib/parse.js";
import { handler, pathParam } from "../middleware.js";

export const conceptsRouter = Router();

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

conceptsRouter.get(
  "/domains/:code/concepts",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    const limit = parsePositiveInt(req.query["limit"], 100, { max: 500, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;
    const q = typeof req.query["q"] === "string" && req.query["q"].trim() !== ""
      ? req.query["q"].trim()
      : undefined;
    const kind = typeof req.query["kind"] === "string" && req.query["kind"] !== ""
      ? req.query["kind"]
      : undefined;

    const result = await listConcepts(db, domain.id, {
      limit,
      offset,
      ...(q !== undefined ? { q } : {}),
      ...(kind !== undefined ? { kind } : {}),
      ...(() => {
        const status = parseStatus(req.query["status"]);
        return status !== undefined ? { status } : {};
      })(),
    });

    res.json({ domain: { code: domain.code, name: domain.name }, ...result });
  }),
);

conceptsRouter.get(
  "/domains/:code/concepts/:slug",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    res.json(await getConceptDetail(db, domain.id, pathParam(req, "slug")));
  }),
);

/** Historia completa de un concepto: para ver que el versionado es real. */
conceptsRouter.get(
  "/domains/:code/concepts/:slug/versions",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    res.json({ items: await listConceptVersions(db, domain.id, pathParam(req, "slug")) });
  }),
);
