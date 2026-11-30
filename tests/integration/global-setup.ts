import { execSync } from "node:child_process";

/**
 * Bring the test database up to the latest migrations (non-destructive). Every test builds its own
 * isolated project, so no reset is needed between runs.
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://changeflow:changeflow@localhost:5433/changeflow_test";
  if (!/_test\b/.test(url)) throw new Error(`Refusing to run integration tests against a non-test database: ${url}`);
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
