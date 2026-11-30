/**
 * Plain TypeScript mirrors of the Prisma enums (EXECUTION_PLAN D7).
 * `lib/core/*` must never import Prisma or Next so it stays pure and unit-testable.
 * A test (`enums.test.ts`) asserts these stay in sync with `prisma/schema.prisma`.
 */

export const ROLES = ["ADMIN", "REQUESTER", "DEVELOPER", "REVIEWER", "CCA", "AUDITOR"] as const;
export type Role = (typeof ROLES)[number];

export const SCI_TYPES = ["REQUIREMENTS", "DESIGN", "DATABASE", "SOURCE", "TEST", "MANUAL", "OTHER"] as const;
export type SciType = (typeof SCI_TYPES)[number];

export const SCI_STATUSES = ["DRAFT", "UNDER_REVIEW", "BASELINED", "CHECKED_OUT"] as const;
export type SciStatus = (typeof SCI_STATUSES)[number];

export const DEPENDENCY_TYPES = ["DERIVED_FROM", "IMPLEMENTS", "TESTS", "USES", "DOCUMENTS"] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export const CHANGE_TYPES = ["CORRECTIVE", "ADAPTIVE", "PERFECTIVE", "PREVENTIVE"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CR_STATUSES = [
  "SUBMITTED",
  "UNDER_EVALUATION",
  "PENDING_DECISION",
  "APPROVED",
  "REJECTED",
  "DEFERRED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "AUDIT",
  "CLOSED",
  "WITHDRAWN",
] as const;
export type CrStatus = (typeof CR_STATUSES)[number];

export const RISK_LEVELS = ["LOW", "MEDIUM", "HIGH"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const DECISION_KINDS = ["APPROVE", "REJECT", "DEFER", "REOPEN"] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

export const ECO_TASK_STATUSES = ["TODO", "CHECKED_OUT", "CHECKED_IN"] as const;
export type EcoTaskStatus = (typeof ECO_TASK_STATUSES)[number];

export const REVIEW_VERDICTS = ["APPROVED", "CHANGES_REQUESTED"] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

export const AUDIT_RESULTS = ["PASS", "FAIL"] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];

/** Key prefix per SCI type, e.g. REQUIREMENTS → "SCI-REQ" → "SCI-REQ-001". */
export const SCI_KEY_PREFIX: Record<SciType, string> = {
  REQUIREMENTS: "SCI-REQ",
  DESIGN: "SCI-DES",
  DATABASE: "SCI-DB",
  SOURCE: "SCI-SRC",
  TEST: "SCI-TST",
  MANUAL: "SCI-MAN",
  OTHER: "SCI-OTH",
};

export function formatSciKey(type: SciType, n: number): string {
  return `${SCI_KEY_PREFIX[type]}-${String(n).padStart(3, "0")}`;
}

export function formatCrNumber(n: number): string {
  return `CR-${String(n).padStart(3, "0")}`;
}

export const TERMINAL_CR_STATUSES: readonly CrStatus[] = ["REJECTED", "CLOSED", "WITHDRAWN"];
