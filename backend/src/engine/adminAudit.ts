import type { Request } from "express";
import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { CurrentUser } from "./users.js";

function maskedIp(raw: string | undefined): string {
  if (raw === undefined || raw === "") return "unknown";
  const ip = raw.replace(/^::ffff:/, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.replace(/\.\d+$/, ".x");
  if (ip.includes(":")) return `${ip.split(":").slice(0, 4).join(":")}::`;
  return "unknown";
}

function clientName(req: Request): string {
  const value = req.header("user-agent")?.trim();
  if (value === undefined || value === "") return "unknown";
  const browser = /Edg\//.test(value) ? "Edge" : /Chrome\//.test(value) ? "Chrome" : /Firefox\//.test(value) ? "Firefox" : /Safari\//.test(value) ? "Safari" : /curl\//i.test(value) ? "curl" : /node/i.test(value) ? "Node.js" : "Otro cliente";
  const os = /Windows/i.test(value) ? "Windows" : /Android/i.test(value) ? "Android" : /iPhone|iPad/i.test(value) ? "iOS" : /Mac OS/i.test(value) ? "macOS" : /Linux/i.test(value) ? "Linux" : null;
  return os === null ? browser : `${browser} · ${os}`;
}

export async function auditAdminAction(
  db: Kysely<Database>, req: Request, actor: CurrentUser | null,
  action: string, outcome: "success" | "rejected" | "failure",
  target?: { type: string; id: string },
): Promise<void> {
  await db.insertInto("admin_audit_log").values({
    actor_id: actor?.id ?? null,
    actor_name: actor?.username ?? null,
    action, outcome,
    target_type: target?.type ?? null,
    target_id: target?.id ?? null,
    request_id: req.requestId,
    ip_masked: maskedIp(req.ip ?? req.socket.remoteAddress),
    user_agent: clientName(req),
  }).execute();
}

export async function listAdminAudit(db: Kysely<Database>, limit: number, offset: number) {
  const [items, total] = await Promise.all([
    db.selectFrom("admin_audit_log").selectAll().orderBy("occurred_at", "desc").orderBy("id", "desc").limit(limit).offset(offset).execute(),
    db.selectFrom("admin_audit_log").select(({ fn }) => fn.countAll<number>().as("count")).executeTakeFirstOrThrow(),
  ]);
  return { items: items.map((item) => ({
    id: Number(item.id), actor: item.actor_name, action: item.action, outcome: item.outcome,
    targetType: item.target_type, targetId: item.target_id, requestId: item.request_id,
    ipMasked: item.ip_masked, userAgent: item.user_agent, occurredAt: new Date(String(item.occurred_at)).toISOString(),
  })), total: Number(total.count), limit, offset };
}
