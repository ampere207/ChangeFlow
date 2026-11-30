/** Demo accounts for the CampusConnect seed (spec §10). Shown on the login page when DEMO_MODE=true. */
import type { Role } from "@/lib/core/types";

export const DEMO_PASSWORD = "demo1234";

export const DEMO_USERS: { key: string; name: string; email: string; roles: Role[]; avatarColor: string }[] = [
  { key: "asha", name: "Asha", email: "asha@changeflow.dev", roles: ["ADMIN"], avatarColor: "#12B886" },
  { key: "ravi", name: "Ravi", email: "ravi@changeflow.dev", roles: ["REQUESTER"], avatarColor: "#38BDF8" },
  { key: "meera", name: "Meera", email: "meera@changeflow.dev", roles: ["DEVELOPER"], avatarColor: "#A78BFA" },
  { key: "karthik", name: "Karthik", email: "karthik@changeflow.dev", roles: ["DEVELOPER"], avatarColor: "#F59E0B" },
  { key: "neha", name: "Neha", email: "neha@changeflow.dev", roles: ["REVIEWER"], avatarColor: "#EC4899" },
  { key: "vikram", name: "Vikram", email: "vikram@changeflow.dev", roles: ["CCA"], avatarColor: "#6366F1" },
  { key: "sana", name: "Sana", email: "sana@changeflow.dev", roles: ["AUDITOR"], avatarColor: "#14B8A6" },
];

export const isDemoMode = () => process.env.DEMO_MODE === "true";
