import { describe, expect, it } from "vitest";
import * as Prisma from "@prisma/client";
import * as T from "../types";

// Guards EXECUTION_PLAN D7: the pure core mirrors must match the Prisma schema.
describe("core enums mirror Prisma enums", () => {
  it.each([
    ["Role", T.ROLES],
    ["SciType", T.SCI_TYPES],
    ["SciStatus", T.SCI_STATUSES],
    ["DependencyType", T.DEPENDENCY_TYPES],
    ["ChangeType", T.CHANGE_TYPES],
    ["Priority", T.PRIORITIES],
    ["CrStatus", T.CR_STATUSES],
    ["RiskLevel", T.RISK_LEVELS],
    ["DecisionKind", T.DECISION_KINDS],
    ["EcoTaskStatus", T.ECO_TASK_STATUSES],
    ["ReviewVerdict", T.REVIEW_VERDICTS],
    ["AuditResult", T.AUDIT_RESULTS],
  ] as const)("%s", (name, values) => {
    const prismaEnum = (Prisma as unknown as Record<string, Record<string, string>>)[name];
    expect(Object.values(prismaEnum).sort()).toEqual([...values].sort());
  });

  it("formats keys", () => {
    expect(T.formatSciKey("REQUIREMENTS", 1)).toBe("SCI-REQ-001");
    expect(T.formatCrNumber(14)).toBe("CR-014");
  });
});
