/**
 * Configuration audit (spec §5.6), after Pressman's audit questions.
 * The tool pre-fills what it can verify (questions 1, 2, 4, 6) with evidence; the auditor answers all six.
 */
import { DomainError } from "./errors";
import type { ReviewVerdict, SciStatus } from "./types";

export const AUDIT_QUESTIONS = [
  { n: 1, text: "Was the change described in the ECO made, and were any extra, unapproved modifications included?" },
  { n: 2, text: "Was a technical review carried out?" },
  { n: 3, text: "Was the defined process followed and were standards applied?" },
  { n: 4, text: "Is the change clearly marked in the SCI (version, date, author recorded; attributes updated)?" },
  { n: 5, text: "Were SCM procedures for recording and reporting the change followed?" },
  { n: 6, text: "Were all related SCIs (from the impact analysis) updated as needed?" },
] as const;

export type AuditQuestionNumber = (typeof AUDIT_QUESTIONS)[number]["n"];
export type AuditAnswerValue = "YES" | "NO" | "NA";
export type AuditAnswers = Partial<Record<AuditQuestionNumber, { value: AuditAnswerValue; note?: string }>>;

export type AutoCheckStatus = "PASS" | "FAIL" | "NEEDS_JUSTIFICATION";

export interface AutoCheck {
  question: 1 | 2 | 4 | 6;
  status: AutoCheckStatus;
  summary: string;
  evidence: Record<string, unknown>;
}

export interface AuditVersion {
  sciId: string;
  version: string;
  authorId: string | null;
  createdAt: Date | null;
  changeSummary: string;
}

export interface AuditReview {
  sciId: string;
  verdict: ReviewVerdict;
  round: number;
}

export interface AutoCheckInput {
  /** SCIs the ECO told developers to change. */
  ecoSciIds: readonly string[];
  /** Every version created under this CR (any SCI). */
  versions: readonly AuditVersion[];
  reviews: readonly AuditReview[];
  /** Review round that counts (latest). Defaults to the highest round present. */
  currentRound?: number;
  /** Impacted SCIs confirmed in the evaluation / impact analysis. */
  impactedSciIds: readonly string[];
}

const uniq = (xs: Iterable<string>) => [...new Set(xs)];

export function runAutoChecks(input: AutoCheckInput): AutoCheck[] {
  const changed = uniq(input.versions.map((v) => v.sciId));
  const eco = uniq(input.ecoSciIds);

  // (1) every ECO SCI has a version; nothing outside the ECO changed under this CR
  const missing = eco.filter((s) => !changed.includes(s));
  const extra = changed.filter((s) => !eco.includes(s));
  const c1: AutoCheck = {
    question: 1,
    status: missing.length || extra.length ? "FAIL" : "PASS",
    summary:
      missing.length || extra.length
        ? [missing.length && `No new version for ${missing.length} ECO SCI(s)`, extra.length && `${extra.length} SCI(s) changed outside the ECO`]
            .filter(Boolean)
            .join("; ")
        : `All ${eco.length} ECO SCI(s) have new versions and nothing else changed.`,
    evidence: { missing, extra, changed },
  };

  // (2) an approved review exists (for every ECO SCI, in the current round)
  const round = input.currentRound ?? input.reviews.reduce((m, r) => Math.max(m, r.round), 0);
  const approved = uniq(input.reviews.filter((r) => r.round === round && r.verdict === "APPROVED").map((r) => r.sciId));
  const unreviewed = eco.filter((s) => !approved.includes(s));
  const c2: AutoCheck = {
    question: 2,
    status: eco.length > 0 && unreviewed.length === 0 ? "PASS" : "FAIL",
    summary: unreviewed.length || eco.length === 0 ? `${unreviewed.length} SCI(s) lack an approved review.` : `Review round ${round} approved every changed SCI.`,
    evidence: { round, approved, unreviewed },
  };

  // (4) version metadata present
  const incomplete = input.versions
    .filter((v) => !v.version || !v.authorId || !v.createdAt || !v.changeSummary.trim())
    .map((v) => ({ sciId: v.sciId, version: v.version }));
  const c4: AutoCheck = {
    question: 4,
    status: incomplete.length || input.versions.length === 0 ? "FAIL" : "PASS",
    summary: incomplete.length
      ? `${incomplete.length} version(s) are missing version, date, author or summary.`
      : input.versions.length === 0
        ? "No versions were recorded under this change."
        : `All ${input.versions.length} version(s) record version, date, author and summary.`,
    evidence: { incomplete },
  };

  // (6) impacted SCIs vs SCIs actually changed
  const untouched = uniq(input.impactedSciIds).filter((s) => !changed.includes(s));
  const c6: AutoCheck = {
    question: 6,
    status: untouched.length ? "NEEDS_JUSTIFICATION" : "PASS",
    summary: untouched.length
      ? `${untouched.length} impacted SCI(s) were not changed — justify why each was not needed.`
      : "Every impacted SCI was updated.",
    evidence: { impactedButUntouched: untouched },
  };

  return [c1, c2, c4, c6];
}

/** Suggested answers from auto-checks: PASS → YES, FAIL → NO, needs justification → left for the auditor. */
export function prefillAnswers(checks: readonly AutoCheck[]): AuditAnswers {
  const answers: AuditAnswers = {};
  for (const c of checks) {
    if (c.status === "NEEDS_JUSTIFICATION") continue;
    // YES = "this was done correctly" for every question (for Q1: the ECO change was made with no extras).
    answers[c.question] = { value: c.status === "PASS" ? "YES" : "NO", note: c.summary };
  }
  return answers;
}

export function unansweredQuestions(answers: AuditAnswers): AuditQuestionNumber[] {
  return AUDIT_QUESTIONS.map((q) => q.n).filter((n) => !answers[n]);
}

/**
 * Validates an auditor's submission. PASS needs all six answered, no "NO" answers and a note on every
 * NEEDS_JUSTIFICATION check; FAIL needs findings.
 */
export function validateAuditSubmission(sub: {
  result: "PASS" | "FAIL";
  answers: AuditAnswers;
  findings?: string;
  checks: readonly AutoCheck[];
}): void {
  if (sub.result === "FAIL") {
    if (!sub.findings?.trim()) throw new DomainError("VALIDATION", "Findings are required when an audit fails.");
    return;
  }
  const missing = unansweredQuestions(sub.answers);
  if (missing.length) throw new DomainError("VALIDATION", `Answer every audit question first (missing ${missing.join(", ")}).`, { missing });
  const no = AUDIT_QUESTIONS.map((q) => q.n).filter((n) => sub.answers[n]?.value === "NO");
  if (no.length) throw new DomainError("VALIDATION", `An audit with "No" answers (question ${no.join(", ")}) can't pass.`, { no });
  for (const c of sub.checks) {
    if (c.status === "NEEDS_JUSTIFICATION" && !sub.answers[c.question]?.note?.trim()) {
      throw new DomainError("VALIDATION", `Question ${c.question} needs a justification note.`);
    }
    if (c.status === "FAIL") {
      throw new DomainError("VALIDATION", `Automatic check for question ${c.question} failed: ${c.summary}`);
    }
  }
}

// ─── Baseline audit ─────────────────────────────────────────────────────────

export interface BaselineAuditItem {
  sciId: string;
  key: string;
  status: SciStatus;
}

export interface BaselineAuditIssue {
  sciId: string;
  key: string;
  problem: "NOT_REVIEWED" | "CHECKED_OUT" | "OPEN_CR";
}

/** A baseline is sound when every SCI is reviewed (not DRAFT / CHECKED_OUT) and has no open CR. */
export function runBaselineAudit(items: readonly BaselineAuditItem[], sciIdsWithOpenCr: readonly string[]): {
  result: "PASS" | "FAIL";
  issues: BaselineAuditIssue[];
} {
  const issues: BaselineAuditIssue[] = [];
  for (const i of items) {
    if (i.status === "DRAFT") issues.push({ sciId: i.sciId, key: i.key, problem: "NOT_REVIEWED" });
    if (i.status === "CHECKED_OUT") issues.push({ sciId: i.sciId, key: i.key, problem: "CHECKED_OUT" });
    if (sciIdsWithOpenCr.includes(i.sciId)) issues.push({ sciId: i.sciId, key: i.key, problem: "OPEN_CR" });
  }
  return { result: issues.length ? "FAIL" : "PASS", issues };
}

/** SCIs eligible for a new baseline (spec §5.3, EXECUTION_PLAN D1). */
export function isBaselineEligible(status: SciStatus): boolean {
  return status === "UNDER_REVIEW" || status === "BASELINED";
}
