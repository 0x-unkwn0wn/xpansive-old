/**
 * Rutas de catalogo: dominios, clasificaciones, tipos de relacion, reglas y log
 * de eventos.
 *
 * **Leer es publico; crear un dominio o una clasificacion es de admin.** Es la
 * misma frontera de la fase 7 (leer / escribir) aplicada al catalogo: que
 * dominios existen y como se clasifican sus conceptos es parte del grafo y se ve
 * desde fuera, pero darlos de alta es administracion. No pasan por el flujo de
 * propuestas porque no afirman nada sobre el mundo: son el continente, y una
 * propuesta necesita que el continente exista para poder validarse contra el.
 *
 * El listado de cuentas NO esta aqui, aunque lo estuvo: ver quien tiene acceso y
 * con que rol es administracion, y vive en routes/auth.ts detras de un admin.
 */
import { Router } from "express";
import { sql } from "kysely";
import { db } from "../../db/client.js";
import { createConceptKind, listConceptKinds } from "../../engine/concepts.js";
import { createDomain, updateDomainDescription } from "../../engine/domains.js";
import { createKnowledgeSpace, listKnowledgeSpaces } from "../../engine/knowledgeSpaces.js";
import { listRelationTypes } from "../../engine/relations.js";
import { assertIsAdmin } from "../../engine/users.js";
import {
  asObject,
  parsePositiveInt,
  rejectUnknownKeys,
  requireCode,
  requireSlug,
  requireString,
} from "../../lib/parse.js";
import { describeRules } from "../../validation/registry.js";
import { handler, requireUser } from "../middleware.js";
import { auditAdminAction } from "../../engine/adminAudit.js";

export const catalogRouter = Router();

catalogRouter.get(
  "/health",
  handler(async (_req, res) => {
    // Una consulta real: si Postgres no responde, la API no esta sana.
    await db.selectFrom("domain").select("id").limit(1).execute();
    res.json({ status: "ok" });
  }),
);

catalogRouter.get(
  "/knowledge-spaces",
  handler(async (_req, res) => {
    res.json({ items: await listKnowledgeSpaces(db) });
  }),
);

catalogRouter.post(
  "/knowledge-spaces",
  handler(async (req, res) => {
    const actor = requireUser(req); assertIsAdmin(actor);
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["code", "name", "description"], "body");
    const item = await createKnowledgeSpace(db, {
      code: requireSlug(body, "code"),
      name: requireString(body, "name", { max: 120 }),
      description: body.description === undefined ? undefined : requireString(body, "description", { min: 0, max: 500 }),
    });
    await auditAdminAction(db, req, actor, "create_knowledge_space", "success", { type: "knowledge_space", id: item.code });
    res.status(201).json(item);
  }),
);

catalogRouter.get(
  "/domains",
  handler(async (req, res) => {
    const spaceCode = typeof req.query["knowledgeSpace"] === "string" ? req.query["knowledgeSpace"] : undefined;
    const items = await db
      .selectFrom("domain as d")
      .innerJoin("knowledge_space as ks", "ks.id", "d.knowledge_space_id")
      .select([
        "d.id as id", "d.code as code", "d.name as name", "d.description as description",
        "ks.code as knowledgeSpaceCode", "ks.name as knowledgeSpaceName",
        sql<number>`(
          SELECT count(*)::int FROM learning_path lp
          JOIN learning_path_head lph ON lph.path_id = lp.id
          JOIN learning_path_version lpv ON lpv.id = lph.current_version_id
          WHERE lp.domain_id = d.id AND lpv.status = 'published'
        )`.as("publishedRouteCount"),
        sql<number>`(
          SELECT count(*)::int FROM learning_path lp
          JOIN learning_path_head lph ON lph.path_id = lp.id
          JOIN learning_path_version lpv ON lpv.id = lph.current_version_id
          WHERE lp.domain_id = d.id AND lpv.status = 'draft'
        )`.as("draftRouteCount"),
        sql<number>`(
          SELECT count(DISTINCT lpbc.concept_id)::int FROM learning_path lp
          JOIN learning_path_head lph ON lph.path_id = lp.id
          JOIN learning_path_block lpb ON lpb.path_version_id = lph.current_version_id
          JOIN learning_path_block_concept lpbc ON lpbc.learning_path_block_id = lpb.id
          WHERE lp.domain_id = d.id
        )`.as("conceptCount"),
        sql<Date | null>`(
          SELECT max(lpv.created_at) FROM learning_path lp
          JOIN learning_path_head lph ON lph.path_id = lp.id
          JOIN learning_path_version lpv ON lpv.id = lph.current_version_id
          WHERE lp.domain_id = d.id
        )`.as("lastUpdatedAt"),
      ])
      .$if(spaceCode !== undefined, (qb) => qb.where("ks.code", "=", spaceCode!))
      // `cs` queda como identidad de compatibilidad del seed original. Tras
      // redistribuir sus rutas no representa un área editorial navegable.
      .where((eb) => eb.or([
        eb("d.code", "!=", "cs"),
        eb.exists(eb.selectFrom("learning_path as visible_lp").select("visible_lp.id").whereRef("visible_lp.domain_id", "=", "d.id")),
      ]))
      .orderBy("d.code", "asc")
      .execute();
    res.json({ items: items.map(({ knowledgeSpaceCode, knowledgeSpaceName, ...item }) => ({
      ...item, knowledgeSpace: { code: knowledgeSpaceCode, name: knowledgeSpaceName },
    })) });
  }),
);

/**
 * Alta de un dominio. El `code` es un slug porque es la primera mitad de la URL
 * publica de sus rutas (`/sec/rutas/analisis-de-trafico`), no un identificador
 * interno. Ya no prefija conceptos: esos viven en `/conceptos/:slug`.
 */
catalogRouter.post(
  "/domains",
  handler(async (req, res) => {
    const actor = requireUser(req); assertIsAdmin(actor);
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["code", "name", "description", "knowledgeSpace"], "body");

    const domain = await createDomain(db, {
      code: requireSlug(body, "code"),
      name: requireString(body, "name", { max: 120 }),
      description:
        body.description === undefined
          ? undefined
          : requireString(body, "description", { min: 0, max: 500 }),
      knowledgeSpace: body.knowledgeSpace === undefined ? undefined : requireSlug(body, "knowledgeSpace"),
    });

    res.status(201).json({
      ...domain,
      publishedRouteCount: 0,
      draftRouteCount: 0,
      conceptCount: 0,
      lastUpdatedAt: null,
    });

    await auditAdminAction(db, req, actor, "create_domain", "success", { type: "domain", id: domain.code });
  }),
);

catalogRouter.patch(
  "/domains/:code",
  handler(async (req, res) => {
    const actor = requireUser(req); assertIsAdmin(actor);
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["description"], "body");
    const description = requireString(body, "description", { min: 0, max: 500 });
    const code = requireSlug(req.params, "code");
    const updated = await updateDomainDescription(db, code, description);
    await auditAdminAction(db, req, actor, "update_domain", "success", { type: "domain", id: code });
    res.json(updated);
  }),
);

catalogRouter.get(
  "/concept-kinds",
  handler(async (_req, res) => {
    res.json({ items: await listConceptKinds(db) });
  }),
);

/**
 * Declara una clasificacion nueva.
 *
 * Ya no cuelga de un dominio (`POST /domains/:code/concept-kinds` desaparecio con
 * la 0014): una clasificacion propia de un dominio no tendria a que aplicarse,
 * porque los conceptos que clasifica no estan en ninguno.
 */
catalogRouter.post(
  "/concept-kinds",
  handler(async (req, res) => {
    assertIsAdmin(requireUser(req));
    const body = asObject(req.body, "body");
    rejectUnknownKeys(body, ["code", "label"], "body");

    const kind = await createConceptKind(db, {
      code: requireCode(body, "code"),
      label: requireString(body, "label", { max: 120 }),
    });

    res.status(201).json(kind);
  }),
);

catalogRouter.get(
  "/relation-types",
  handler(async (_req, res) => {
    res.json({ items: await listRelationTypes(db) });
  }),
);

/** Catalogo de reglas de validacion activas: documenta el motor en caliente. */
catalogRouter.get("/validation-rules", (_req, res) => {
  res.json({ items: describeRules() });
});

/**
 * Log de eventos. Es la historia reproducible del grafo: cada fila es un merge y
 * dice de que version a que version paso una entidad. Uno solo desde la 0014,
 * porque el grafo tambien lo es.
 */
catalogRouter.get(
  "/events",
  handler(async (req, res) => {
    requireUser(req);
    const limit = parsePositiveInt(req.query["limit"], 50, { max: 200, path: "limit" });
    const offset = parsePositiveInt(req.query["offset"], 1, { path: "offset" }) - 1;

    const { total } = await db
      .selectFrom("graph_event")
      .select((eb) => eb.fn.countAll<number>().as("total"))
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
