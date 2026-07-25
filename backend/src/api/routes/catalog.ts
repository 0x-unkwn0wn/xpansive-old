/**
 * Rutas de catalogo: dominios, usuarios, clasificaciones, reglas y log de
 * eventos. Todo lectura y sin identidad requerida.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import { getDomainByCode, listConceptKinds } from "../../engine/concepts.js";
import { listRelationTypes } from "../../engine/relations.js";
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
    res.json({ items: await listRelationTypes(db, domain.id) });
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
      // Una relacion no tiene slug, asi que sin resolver su trio el log queda en
      // una lista de "creo una relacion" indistinguibles. Se lee de la version a
      // la que apunta el evento, no de la vigente: el log cuenta lo que paso
      // entonces, no lo que hay ahora.
      .leftJoin("relation_version as erv", "erv.id", "ge.to_version_id")
      .leftJoin("concept as esc", "esc.id", "erv.source_concept_id")
      .leftJoin("concept as etc", "etc.id", "erv.target_concept_id")
      .leftJoin("relation_type as ert", "ert.id", "erv.relation_type_id")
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
        "esc.slug as relationSourceSlug",
        "ert.code as relationType",
        "etc.slug as relationTargetSlug",
      ])
      .where("ge.domain_id", "=", domain.id)
      .orderBy("ge.event_seq", "desc")
      .limit(limit)
      .offset(offset)
      .execute();

    res.json({
      total: Number(total),
      items: items.map(
        ({ relationSourceSlug, relationType, relationTargetSlug, ...row }) => ({
          ...row,
          occurredAt: new Date(row.occurredAt as unknown as string).toISOString(),
          isCreation: row.fromVersionId === null,
          /** Trio legible de la arista, o null si el evento no es de relacion. */
          relationLabel:
            relationSourceSlug !== null &&
            relationType !== null &&
            relationTargetSlug !== null
              ? `${relationSourceSlug} ${relationType} ${relationTargetSlug}`
              : null,
        }),
      ),
    });
  }),
);
