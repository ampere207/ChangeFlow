import { execSync } from "node:child_process";

/** Every run starts from the same demo data (spec §11: "against a freshly seeded DB"). */
export default function globalSetup() {
  execSync("npm run db:seed", { stdio: "inherit" });
}
