import { defineConfig } from "vitest/config";

/** DB integration tests: they run the real services against a separate test database. */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/integration/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://changeflow:changeflow@localhost:5433/changeflow_test" },
  },
});
