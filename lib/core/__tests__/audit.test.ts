import { describe, expect, it } from "vitest";
import {
  AUDIT_QUESTIONS,
  isBaselineEligible,
  prefillAnswers,
  runAutoChecks,
  runBaselineAudit,
  unansweredQuestions,
  validateAuditSubmission,
  type AuditAnswers,
  type AuditVersion,
  type AutoCheckInput,
} from "../audit";

const at = new Date("2026-11-20T10:00:00Z");
const v = (sciId: string, extra: Partial<AuditVersion> = {}): AuditVersion => ({
  sciId,
  version: "1.5",
  authorId: "meera",
  createdAt: at,
  changeSummary: "Implement waitlist",
  ...extra,
});
const check = (input: AutoCheckInput, q: number) => runAutoChecks(input).find((c) => c.question === q)!;

const clean: AutoCheckInput = {
  ecoSciIds: ["A", "B"],
  versions: [v("A"), v("B")],
  reviews: [
    { sciId: "A", verdict: "APPROVED", round: 1 },
    { sciId: "B", verdict: "APPROVED", round: 1 },
  ],
  impactedSciIds: ["A", "B"],
};

describe("audit auto-checks (spec §11)", () => {
  it("ECO SCIs = {A, B}; versions exist for A only → check 1 fails listing B", () => {
    const c1 = check({ ...clean, versions: [v("A")] }, 1);
    expect(c1.status).toBe("FAIL");
    expect(c1.evidence.missing).toEqual(["B"]);
    expect(c1.evidence.extra).toEqual([]);
  });

  it("impacted {A, B, C}, changed {A, B} → check 6 lists C as impacted-but-untouched", () => {
    const c6 = check({ ...clean, impactedSciIds: ["A", "B", "C"] }, 6);
    expect(c6.status).toBe("NEEDS_JUSTIFICATION");
    expect(c6.evidence.impactedButUntouched).toEqual(["C"]);
  });
});

describe("audit auto-check details", () => {
  it("a clean change passes checks 1, 2, 4 and 6", () => {
    expect(runAutoChecks(clean).map((c) => [c.question, c.status])).toEqual([
      [1, "PASS"],
      [2, "PASS"],
      [4, "PASS"],
      [6, "PASS"],
    ]);
  });
  it("check 1 flags SCIs changed outside the ECO", () => {
    const c1 = check({ ...clean, versions: [v("A"), v("B"), v("Z")] }, 1);
    expect(c1.status).toBe("FAIL");
    expect(c1.evidence.extra).toEqual(["Z"]);
  });
  it("check 2 uses only the latest review round", () => {
    const reviews = [
      { sciId: "A", verdict: "APPROVED" as const, round: 1 },
      { sciId: "B", verdict: "APPROVED" as const, round: 1 },
      { sciId: "A", verdict: "APPROVED" as const, round: 2 },
      { sciId: "B", verdict: "CHANGES_REQUESTED" as const, round: 2 },
    ];
    const c2 = check({ ...clean, reviews }, 2);
    expect(c2.status).toBe("FAIL");
    expect(c2.evidence.unreviewed).toEqual(["B"]);
    expect(check({ ...clean, reviews }, 2).evidence.round).toBe(2);
    expect(check({ ...clean, reviews: [] }, 2).status).toBe("FAIL");
  });
  it("check 4 fails on missing metadata or no versions", () => {
    expect(check({ ...clean, versions: [v("A"), v("B", { changeSummary: "  " })] }, 4).status).toBe("FAIL");
    expect(check({ ...clean, versions: [v("A", { authorId: null }), v("B")] }, 4).evidence.incomplete).toEqual([{ sciId: "A", version: "1.5" }]);
    expect(check({ ...clean, versions: [] }, 4).status).toBe("FAIL");
  });
  it("prefills YES/NO and leaves justification questions blank", () => {
    const checks = runAutoChecks({ ...clean, versions: [v("A")], impactedSciIds: ["A", "B", "C"] });
    const a = prefillAnswers(checks);
    expect(a[1]?.value).toBe("NO");
    expect(a[4]?.value).toBe("YES");
    expect(a[6]).toBeUndefined();
    expect(unansweredQuestions(a)).toEqual([3, 5, 6]);
  });
});

describe("audit submission rules", () => {
  const all = (value: "YES" | "NO" | "NA" = "YES"): AuditAnswers =>
    Object.fromEntries(AUDIT_QUESTIONS.map((q) => [q.n, { value, note: "ok" }])) as AuditAnswers;
  const checks = runAutoChecks(clean);

  it("pass with every answer YES/NA", () => {
    expect(() => validateAuditSubmission({ result: "PASS", answers: all(), checks })).not.toThrow();
    expect(() => validateAuditSubmission({ result: "PASS", answers: { ...all(), 3: { value: "NA" } }, checks })).not.toThrow();
  });
  it("pass is refused with missing answers, a NO, or a failed auto-check", () => {
    const partial = all();
    delete partial[5];
    expect(() => validateAuditSubmission({ result: "PASS", answers: partial, checks })).toThrow(/missing 5/);
    expect(() => validateAuditSubmission({ result: "PASS", answers: { ...all(), 2: { value: "NO" } }, checks })).toThrow(/can't pass/);
    const failing = runAutoChecks({ ...clean, versions: [v("A")] });
    expect(() => validateAuditSubmission({ result: "PASS", answers: all(), checks: failing })).toThrow(/question 1 failed/);
  });
  it("impacted-but-untouched SCIs need a justification note", () => {
    const needs = runAutoChecks({ ...clean, impactedSciIds: ["A", "B", "C"] });
    const answers = { ...all(), 6: { value: "YES" as const, note: "" } };
    expect(() => validateAuditSubmission({ result: "PASS", answers, checks: needs })).toThrow(/justification/);
    answers[6].note = "C only needs a manual re-read";
    expect(() => validateAuditSubmission({ result: "PASS", answers, checks: needs })).not.toThrow();
  });
  it("fail needs findings", () => {
    expect(() => validateAuditSubmission({ result: "FAIL", answers: {}, checks })).toThrow(/Findings/);
    expect(() => validateAuditSubmission({ result: "FAIL", answers: {}, findings: "Test plan stale", checks })).not.toThrow();
  });
});

describe("baseline audit", () => {
  it("passes when everything is reviewed and has no open CR", () => {
    expect(runBaselineAudit([{ sciId: "a", key: "SCI-REQ-001", status: "BASELINED" }], []).result).toBe("PASS");
  });
  it("reports drafts, locks and open CRs", () => {
    const r = runBaselineAudit(
      [
        { sciId: "a", key: "SCI-REQ-001", status: "DRAFT" },
        { sciId: "b", key: "SCI-SRC-001", status: "CHECKED_OUT" },
        { sciId: "c", key: "SCI-SRC-002", status: "BASELINED" },
      ],
      ["c"],
    );
    expect(r.result).toBe("FAIL");
    expect(r.issues.map((i) => i.problem)).toEqual(["NOT_REVIEWED", "CHECKED_OUT", "OPEN_CR"]);
  });
  it("eligibility for a new baseline", () => {
    expect(isBaselineEligible("UNDER_REVIEW")).toBe(true);
    expect(isBaselineEligible("BASELINED")).toBe(true);
    expect(isBaselineEligible("DRAFT")).toBe(false);
    expect(isBaselineEligible("CHECKED_OUT")).toBe(false);
  });
});
