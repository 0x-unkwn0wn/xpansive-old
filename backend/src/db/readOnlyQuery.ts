/** Consulta operativa de solo lectura para no depender de `docker compose exec`. */
import pg from "pg";
import { config } from "../config.js";

function decodeSql(): string {
  const encoded = process.argv.find((argument) => argument.startsWith("--base64="))?.slice(9);
  if (encoded === undefined || encoded === "") throw new Error("Falta --base64.");
  const statement = Buffer.from(encoded, "base64").toString("utf8").trim();
  if (statement === "") throw new Error("La consulta está vacía.");
  // Esta utilidad forma parte del monitor: si alguien le pasa accidentalmente
  // una mutación, debe rechazarla antes de conectarse.
  if (/\b(?:insert|update|delete|truncate|drop|alter|create|grant|revoke)\b/iu.test(statement)) {
    throw new Error("readOnlyQuery solo admite consultas de lectura.");
  }
  return statement;
}

const pool = new pg.Pool({
  ...config.database,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 10_000,
});
try {
  const result = await pool.query(decodeSql());
  const results = Array.isArray(result) ? result : [result];
  if (process.argv.includes("--scalar")) {
    const row = results[0]?.rows[0] as Record<string, unknown> | undefined;
    if (row !== undefined) console.log(String(Object.values(row)[0] ?? ""));
  } else {
    for (const item of results) console.table(item.rows);
  }
} finally {
  await pool.end();
}
