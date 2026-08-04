import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { Kysely, Transaction } from "kysely";
import { config } from "../config.js";
import type { Database } from "../db/schema.js";

type Db = Kysely<Database> | Transaction<Database>;

export function markdownHash(markdown: string): string {
  return createHash("sha256").update(markdown, "utf8").digest("hex");
}

function keyFor(hash: string): string {
  return `sha256/${hash.slice(0, 2)}/${hash.slice(2, 4)}/${hash}.md`;
}

function pathFor(key: string): string {
  const path = resolve(config.contentDir, ...key.split("/"));
  if (!path.startsWith(resolve(config.contentDir))) throw new Error("Clave de contenido inválida.");
  return path;
}

/** Escribe una sola vez; dos versiones idénticas comparten el mismo objeto. */
export async function putMarkdown(db: Db, markdown: string): Promise<string> {
  const hash = markdownHash(markdown);
  const storageKey = keyFor(hash);
  const path = pathFor(storageKey);
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(path, markdown, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  await db.insertInto("content_blob").values({
    hash, storage_key: storageKey, media_type: "text/markdown",
    byte_size: Buffer.byteLength(markdown, "utf8"), storage_backend: "filesystem",
  }).onConflict((conflict) => conflict.column("hash").doNothing()).execute();
  return hash;
}

export async function getMarkdown(db: Db, hash: string): Promise<string> {
  const blob = await db.selectFrom("content_blob").select("storage_key")
    .where("hash", "=", hash).executeTakeFirstOrThrow();
  const contents = await readFile(pathFor(blob.storage_key), "utf8");
  if (markdownHash(contents) !== hash) throw new Error(`Contenido corrupto: ${hash}.`);
  return contents;
}

export async function resolveBody(
  db: Db,
  body: string | null,
  contentHash: string | null,
): Promise<string | null> {
  return contentHash === null ? body : getMarkdown(db, contentHash);
}
