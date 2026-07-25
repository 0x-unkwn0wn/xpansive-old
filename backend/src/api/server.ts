import { config } from "../config.js";
import { closeDb } from "../db/client.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { createApp } from "./app.js";

if (isEntrypoint(import.meta.url)) {
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`Phoenix-Knowledge API escuchando en http://localhost:${config.port}`);
    console.log(`  OpenAPI  http://localhost:${config.port}/api/openapi.json`);
    console.log(`  Salud    http://localhost:${config.port}/api/health`);
  });

  const shutdown = (signal: string): void => {
    console.log(`\n${signal} recibido, cerrando...`);
    server.close(() => {
      closeDb()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
