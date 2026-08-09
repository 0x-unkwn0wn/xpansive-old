import { Router } from "express";
import { db } from "../../db/client.js";
import { assertIsAdmin } from "../../engine/users.js";
import { auditAdminAction, listAdminAudit } from "../../engine/adminAudit.js";
import { handler, requireUser } from "../middleware.js";

export const systemRouter = Router();

const startedAt = new Date();
const iso = (value: unknown): string => new Date(String(value)).toISOString();
const optionalIso = (value: string | undefined): string | null => {
  const candidate = value?.trim();
  if (!candidate) return null;
  const parsed = new Date(candidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

async function count(table: "knowledge_space" | "domain" | "concept_head" | "relation_head" | "learning_path_head" | "app_user"): Promise<number> {
  const row = await db.selectFrom(table).select(({ fn }) => fn.countAll<number>().as("count")).executeTakeFirstOrThrow();
  return Number(row.count);
}

systemRouter.get(
  "/admin/system-status",
  handler(async (req, res) => {
    const actor = req.currentUser ?? null;
    if (actor?.role !== "admin") {
      // Solo se anota el rechazo de quien TIENE cuenta. Un intento anonimo no
      // dice nada que la auditoria pueda usar —no hay a quien atribuirlo— y
      // registrarlo convertia esta ruta en una escritura sin autenticar: un
      // bucle de peticiones anonimas hacia crecer `admin_audit_log` sin techo.
      // Quien no tiene sesion se queda en el 401 de `requireUser`.
      if (actor !== null) {
        await auditAdminAction(db, req, actor, "view_system_status", "rejected");
      }
      assertIsAdmin(requireUser(req));
    }
    const databaseStarted = performance.now();
    await db.selectFrom("schema_migration").select("filename").limit(1).execute();
    const databaseLatencyMs = Math.max(0, Math.round(performance.now() - databaseStarted));

    const [spaces, areas, concepts, relations, routes, users, pendingProposals, migration, lastEvent] = await Promise.all([
      count("knowledge_space"), count("domain"), count("concept_head"), count("relation_head"),
      count("learning_path_head"), count("app_user"),
      db.selectFrom("proposal").select(({ fn }) => fn.countAll<number>().as("count"))
        .where("status", "in", ["open", "validating", "changes_requested"]).executeTakeFirstOrThrow(),
      db.selectFrom("schema_migration").select(["filename", "applied_at"]).orderBy("filename", "desc").limit(1).executeTakeFirst(),
      db.selectFrom("graph_event").select(["event_seq", "occurred_at"]).orderBy("event_seq", "desc").limit(1).executeTakeFirst(),
    ]);

    await auditAdminAction(db, req, actor, "view_system_status", "success");
    res.json({
      status: "operational",
      checkedAt: new Date().toISOString(),
      api: { status: "operational", uptimeSeconds: Math.floor(process.uptime()), startedAt: startedAt.toISOString() },
      database: { status: "operational", latencyMs: databaseLatencyMs },
      build: {
        version: process.env["APP_VERSION"] ?? "0.1.0",
        commit: process.env["GIT_COMMIT"] ?? null,
        builtAt: optionalIso(process.env["BUILD_TIME"]),
        node: process.version,
      },
      migration: migration === undefined ? null : { filename: migration.filename, appliedAt: iso(migration.applied_at) },
      metrics: { spaces, areas, concepts, relations, routes, users, pendingProposals: Number(pendingProposals.count) },
      lastGraphEvent: lastEvent === undefined ? null : { sequence: Number(lastEvent.event_seq), createdAt: iso(lastEvent.occurred_at) },
    });
  }),
);

systemRouter.get(
  "/admin/audit-log",
  handler(async (req, res) => {
    assertIsAdmin(requireUser(req));
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query["limit"] ?? "20"), 10) || 20));
    const offset = Math.max(0, Number.parseInt(String(req.query["offset"] ?? "0"), 10) || 0);
    res.json(await listAdminAudit(db, limit, offset));
  }),
);
