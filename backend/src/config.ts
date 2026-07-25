import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const here = dirname(fileURLToPath(import.meta.url));

/** Raiz del monorepo (backend/src/config.ts -> ../..). */
export const repoRoot = resolve(here, "..", "..");

loadDotenv({ path: resolve(repoRoot, ".env"), quiet: true });

export const config = {
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://phoenix:phoenix@localhost:5433/phoenix_knowledge",
  port: Number(process.env.PORT ?? 3001),
  migrationsDir: resolve(repoRoot, "db", "migrations"),
} as const;
