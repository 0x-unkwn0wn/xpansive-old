import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "test/config.test.ts",
      "test/loginRateLimit.test.ts",
      "test/observability.test.ts",
      "test/translation.test.ts",
    ],
  },
});
