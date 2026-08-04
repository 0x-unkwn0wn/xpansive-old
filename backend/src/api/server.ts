import { config } from "../config.js";
import { closeDb } from "../db/client.js";
import { isEntrypoint } from "../lib/entrypoint.js";
import { createApp } from "./app.js";
import { errorFields, log } from "../lib/logger.js";

if (isEntrypoint(import.meta.url)) {
  const app = createApp();
  const server = app.listen(config.port, () => {
    log("info", {
      event: "server_started",
      port: config.port,
      environment: config.nodeEnv,
      openApi: "/api/openapi.json",
      health: "/api/health",
    });
  });

  const shutdown = (signal: string): void => {
    log("info", { event: "server_shutdown", signal });
    server.close(() => {
      closeDb()
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          log("error", { event: "database_close_failed", ...errorFields(error) });
          process.exit(1);
        });
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
