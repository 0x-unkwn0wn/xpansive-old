/**
 * Rutas de catalogo: dominios, usuarios, clasificaciones, reglas y log de
 * eventos. Todo lectura y sin identidad requerida.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import { getDomainByCode, listConceptKinds } from "../../engine/concepts.js";
import { listUsers } from "../../engine/users.js";
import { parsePositiveInt } from "../../lib/parse.js";
import { describeRules } from "../../validation/registry.js";
import { handler, pathParam } from "../middleware.js";

export const catalogRouter = Router();

catalogRouter.get(
  "/health",
  handler(async (_req, res) => {
    // Una consulta real: si Postgres no responde, la API no esta sana.
    await db.selectFrom("domain").select("id").limit(1).execute();
    res.json({ status: "ok" });
  }),
);

/** Los usuarios sembrados, para que el frontend pueble su selector de "actuar como". */
catalogRouter.get(
  "/users",
  handler(async (_req, res) => {
    res.json({ items: await listUsers(db) });
  }),
);

catalogRouter.get(
  "/domains",
  handler(async (_req, res) => {
    const items = await db
      .selectFrom("domain")
      .select(["id", "code", "name"])
      .orderBy("code", "asc")
      .execute();
    res.json({ items });
  }),
);

catalogRouter.get(
  "/domains/:code/concept-kinds",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    res.json({ items: await listConceptKinds(db, domain.id) });
  }),
);

catalogRouter.get(
  "/domains/:code/relation-types",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    const items = await db
      .selectFrom("relation_type as rt")
      .leftJoin("relation_type as inv", "inv.id", "rt.inverse_type_id")
      .select([
        "rt.id as id",
        "rt.code as code",
        "rt.label as label",
        "inv.code as inverseCode",
        "rt.is_symmetric as isSymmetric",
        "rt.is_transitive as isTransitive",
        "rt.allow_cycles as allowCycles",
        "rt.cardinality as cardinality",
        "rt.domain_id as domainId",
      ])
      .where((eb) =>
        eb.or([eb("rt.domain_id", "is", null), eb("rt.domain_id", "=", domain.id)]),
      )
      .orderBy("rt.code", "asc")
      .execute();

    res.json({
      items: items.map(({ domainId, ...rest }) => ({
        ...rest,
        generic: domainId === null,
      })),
    });
  }),
);

/** Catalogo de reglas de validacion activas: documenta el motor en caliente. */
catalogRouter.get("/validation-rules", (_req, res) => {
  res.json({ items: describeRules() });
});

/**
 * Log de eventos del dominio. Es la historia reproducible del grafo: cada fila
 * es un merge y dice de que version a que version paso una entidad.
 */
catalogRouter.get(
  "/domains/:code/events",
  handler(async (req, res) => {
    const domain = await getDomainByCode(db, pathParam(req, "code"));
    const limit = parsePositiveInt(req.query["limit"], 50, { max: 200, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;

    const { total } = await db
      .selectFrom("graph_event")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .where("domain_id", "=", domain.id)
      .executeTakeFirstOrThrow();

    const items = await db
      .selectFrom("graph_event as ge")
      .innerJoin("proposal as p", "p.id", "ge.proposal_id")
      .innerJoin("app_user as u", "u.id", "p.author_id")
      .leftJoin("concept as c", "c.id", "ge.entity_id")
      .select([
        "ge.event_seq as eventSeq",
        "ge.entity_type as entityType",
        "ge.entity_id as entityId",
        "ge.from_version_id as fromVersionId",
        "ge.to_version_id as toVersionId",
        "ge.occurred_at as occurredAt",
        "p.id as proposalId",
        "p.kind as proposalKind",
        "u.username as author",
        "c.slug as conceptSlug",
      ])
      .where("ge.domain_id", "=", domain.id)
      .orderBy("ge.event_seq", "desc")
      .limit(limit)
      .offset(offset)
      .execute();

    res.json({
      total: Number(total),
      items: items.map((row) => ({
        ...row,
        occurredAt: new Date(row.occurredAt as unknown as string).toISOString(),
        isCreation: row.fromVersionId === null,
      })),
    });
  }),
);
