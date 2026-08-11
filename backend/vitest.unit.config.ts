import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "test/config.test.ts",
      "test/loginRateLimit.test.ts",
      "test/agentRateLimit.test.ts",
      "test/publicDiscovery.test.ts",
      "test/mcpHttp.test.ts",
      "test/observability.test.ts",
      "test/translation.test.ts",
      // El analisis del grafo opera sobre un snapshot en memoria, asi que sus
      // tests no necesitan Postgres. Corren igual en `npm test` (la config
      // principal los incluye) y ademas aqui, donde son instantaneos.
      "test/graphTraversal.test.ts",
      "test/graphMetrics.test.ts",
      "test/adaptivePath.test.ts",
      "test/pathPedagogy.test.ts",
    ],
  },
});
