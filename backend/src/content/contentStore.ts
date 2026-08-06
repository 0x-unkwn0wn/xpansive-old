import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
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

/**
 * Resuelve la clave a una ruta dentro de `contentDir`, y comprueba que no se
 * sale.
 *
 * El prefijo se compara CON EL SEPARADOR incluido. Sin el, `/var/content-otro`
 * empieza por `/var/content` y la guarda dejaba pasar un hermano del directorio.
 * Hoy la clave la construye `keyFor` a partir de un SHA-256 y no hay forma de
 * llegar aqui con algo torcido, pero una guarda escrita para defender de un
 * escape tiene que defender de verdad: es lo que la hara valer cuando el
 * `storage_key` venga de otro sitio.
 */
function pathFor(key: string): string {
  const root = resolve(config.contentDir);
  const path = resolve(root, ...key.split("/"));
  if (path !== root && !path.startsWith(root + sep)) {
    throw new Error("Clave de contenido inválida.");
  }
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
