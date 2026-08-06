import type { Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import { ConflictError, NotFoundError } from "../lib/errors.js";

export const DEFAULT_KNOWLEDGE_SPACE = "computer-science";

export interface KnowledgeSpaceRef {
  id: string;
  code: string;
  name: string;
  description: string;
}

export async function listKnowledgeSpaces(db: Kysely<Database>): Promise<KnowledgeSpaceRef[]> {
  return db.selectFrom("knowledge_space").select(["id", "code", "name", "description"])
    .orderBy("name").execute();
}

export async function getKnowledgeSpaceByCode(db: Kysely<Database>, code: string): Promise<KnowledgeSpaceRef> {
  const item = await db.selectFrom("knowledge_space").select(["id", "code", "name", "description"])
    .where("code", "=", code).executeTakeFirst();
  if (item === undefined) throw new NotFoundError(`No existe el espacio de conocimiento "${code}".`);
  return item;
}

export async function createKnowledgeSpace(
  db: Kysely<Database>,
  input: { code: string; name: string; description?: string },
): Promise<KnowledgeSpaceRef> {
  const existing = await db.selectFrom("knowledge_space").select("id").where("code", "=", input.code).executeTakeFirst();
  if (existing !== undefined) throw new ConflictError(`Ya existe el espacio de conocimiento "${input.code}".`);
  return db.insertInto("knowledge_space").values({
    code: input.code, name: input.name, description: input.description ?? "",
  }).returning(["id", "code", "name", "description"]).executeTakeFirstOrThrow();
}
