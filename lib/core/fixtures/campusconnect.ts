/**
 * CampusConnect configuration items and dependencies (spec §10).
 * Shared by the unit tests (§11) and prisma/seed.ts so the two can never drift.
 * Edge order matters: path search follows insertion order (EXECUTION_PLAN §1).
 */
import type { DependencyType, SciType } from "../types";

export const CC_SCIS = [
  { key: "SCI-REQ-001", id: "SRS", name: "Software Requirements Specification", type: "REQUIREMENTS" },
  { key: "SCI-DES-001", id: "Architecture", name: "Architecture design", type: "DESIGN" },
  { key: "SCI-DB-001", id: "DB schema", name: "Database schema", type: "DATABASE" },
  { key: "SCI-SRC-001", id: "Auth", name: "Auth module", type: "SOURCE" },
  { key: "SCI-SRC-002", id: "Event", name: "Event module", type: "SOURCE" },
  { key: "SCI-SRC-003", id: "Registration", name: "Registration module", type: "SOURCE" },
  { key: "SCI-SRC-004", id: "Payment", name: "Payment module", type: "SOURCE" },
  { key: "SCI-SRC-005", id: "Notification", name: "Notification module", type: "SOURCE" },
  { key: "SCI-TST-001", id: "Test plan", name: "Test plan", type: "TEST" },
  { key: "SCI-MAN-001", id: "User manual", name: "User manual", type: "MANUAL" },
] as const satisfies readonly { key: string; id: string; name: string; type: SciType }[];

export type CcSciId = (typeof CC_SCIS)[number]["id"];

/** "from depends on to" — in the order listed in spec §10. */
export const CC_DEPENDENCIES: readonly { from: CcSciId; to: CcSciId; type: DependencyType }[] = [
  { from: "Architecture", to: "SRS", type: "DERIVED_FROM" },
  { from: "DB schema", to: "Architecture", type: "DERIVED_FROM" },
  { from: "Auth", to: "Architecture", type: "IMPLEMENTS" },
  { from: "Auth", to: "DB schema", type: "USES" },
  { from: "Event", to: "Architecture", type: "IMPLEMENTS" },
  { from: "Event", to: "DB schema", type: "USES" },
  { from: "Registration", to: "Event", type: "USES" },
  { from: "Registration", to: "Auth", type: "USES" },
  { from: "Registration", to: "DB schema", type: "USES" },
  { from: "Payment", to: "Registration", type: "USES" },
  { from: "Notification", to: "Registration", type: "USES" },
  { from: "Notification", to: "Event", type: "USES" },
  { from: "Test plan", to: "SRS", type: "TESTS" },
  { from: "Test plan", to: "Auth", type: "TESTS" },
  { from: "Test plan", to: "Event", type: "TESTS" },
  { from: "Test plan", to: "Registration", type: "TESTS" },
  { from: "Test plan", to: "Payment", type: "TESTS" },
  { from: "Test plan", to: "Notification", type: "TESTS" },
  { from: "User manual", to: "SRS", type: "DOCUMENTS" },
];
