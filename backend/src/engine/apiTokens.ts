import { createHash, randomBytes } from "node:crypto";
import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { CurrentUser } from "./users.js";

const PREFIX = "xp_pat_";
const hash = (token: string): string => createHash("sha256").update(token).digest("hex");

export async function createPersonalApiToken(db: Kysely<Database>, userId: string, name: string, expiresAt?: Date) {
  const secret = `${PREFIX}${randomBytes(32).toString("base64url")}`;
  const row = await db.insertInto("personal_api_token").values({
    user_id: userId, name, token_hash: hash(secret), expires_at: expiresAt ?? null,
    last_used_at: null, revoked_at: null,
  }).returning(["id", "name", "created_at as createdAt", "expires_at as expiresAt"]).executeTakeFirstOrThrow();
  return { ...row, token: secret };
}

export async function resolvePersonalApiToken(db: Kysely<Database>, token: string): Promise<CurrentUser | undefined> {
  if (!token.startsWith(PREFIX) || token.length > 100) return undefined;
  const row = await db.selectFrom("personal_api_token as t")
    .innerJoin("app_user as u", "u.id", "t.user_id")
    .select(["t.id as tokenId", "u.id", "u.username", "u.email", "u.role", "u.bio"])
    .where("t.token_hash", "=", hash(token)).where("t.revoked_at", "is", null)
    .where((eb) => eb.or([eb("t.expires_at", "is", null), eb("t.expires_at", ">", new Date())]))
    .where("u.archived_at", "is", null).executeTakeFirst();
  if (!row) return undefined;
  await db.updateTable("personal_api_token").set({ last_used_at: new Date() }).where("id", "=", row.tokenId).execute();
  const { tokenId: _, ...user } = row;
  return user;
}

export async function listPersonalApiTokens(db: Kysely<Database>, userId: string) {
  return db.selectFrom("personal_api_token").select(["id", "name", "created_at as createdAt", "last_used_at as lastUsedAt", "expires_at as expiresAt", "revoked_at as revokedAt"])
    .where("user_id", "=", userId).orderBy("created_at", "desc").execute();
}

export async function revokePersonalApiToken(db: Kysely<Database>, userId: string, id: string): Promise<boolean> {
  const result = await db.updateTable("personal_api_token").set({ revoked_at: new Date() }).where("id", "=", id).where("user_id", "=", userId).where("revoked_at", "is", null).executeTakeFirst();
  return Number(result.numUpdatedRows) === 1;
}
