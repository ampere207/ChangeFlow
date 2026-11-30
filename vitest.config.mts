import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
    coverage: { provider: "v8", include: ["lib/core/**"], exclude: ["lib/core/__tests__/**"] },
  },
});
