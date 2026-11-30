/**
 * Change-request state machine (spec §5.4, EXECUTION_PLAN D2/D3/D4/D9).
 *
 * Each transition declares: from/to states, the permission it needs (roles live in permissions.ts),
 * a Zod payload schema (required fields), guards that need DB context, side-effect tags the server
 * action must perform, and the ActivityEvent type to record.
 *
 * Use `getAllowedTransitions` to drive the UI and `assertTransition` in every server action.
 */
import { z } from "zod";
import { DomainError } from "./errors";
import { can, PermissionError, type Actor, type PermissionResult } from "./permissions";
import { CR_STATUSES, RISK_LEVELS, TERMINAL_CR_STATUSES, type CrStatus } from "./types";

// ─── Payload schemas (required fields per transition) ──────────────────────

const text = (label: string, min = 1) =>
  z.string({ error: `${label} is required.` }).trim().min(min, `${label} is required.`);

export const evaluationSchema = z.object({
  affectedSciIds: z.array(z.string().min(1)).min(1, "Confirm at least one affected SCI."),
  effortDays: z.number({ error: "Estimated effort is required." }).positive("Estimated effort must be more than 0 person-days."),
  riskLevel: z.enum(RISK_LEVELS, { error: "Pick a risk level." }),
  riskDescription: text("Risk description"),
  impactSummary: text("Impact summary"),
  testingNeeded: z.array(z.string().trim().min(1)).default([]),
  alternatives: z.array(z.string().trim().min(1)).default([]),
});

export const ecoTaskSchema = z.object({
  sciId: z.string().min(1),
  assigneeId: z.string().min(1, "Every ECO task needs an assigned developer."),
  description: text("Change description"),
  dueDate: z.coerce.date({ error: "Every ECO task needs a due date." }),
});

const PAYLOADS = {
  START_EVALUATION: z.object({}),
  SUBMIT_EVALUATION: evaluationSchema,
  APPROVE: z.object({ comment: z.string().trim().default("") }),
  REJECT: z.object({ comment: text("A reason for rejecting") }),
  DEFER: z.object({ comment: text("A reason for deferring"), revisitDate: z.coerce.date({ error: "A revisit date is required." }) }),
  REOPEN: z.object({ comment: z.string().trim().default("") }),
  ISSUE_ECO: z.object({ tasks: z.array(ecoTaskSchema).min(1, "An ECO needs at least one SCI task.") }),
  COMPLETE_WORK: z.object({}),
  APPROVE_REVIEW: z.object({ comment: z.string().trim().default("") }),
  REQUEST_CHANGES: z.object({ comment: text("Describe the changes needed") }),
  PASS_AUDIT: z.object({ findings: z.string().trim().optional() }),
  FAIL_AUDIT: z.object({ findings: text("Findings") }),
  WITHDRAW: z.object({ comment: z.string().trim().default("") }),
} as const;

export type TransitionId = keyof typeof PAYLOADS;
export type TransitionPayload<T extends TransitionId> = z.input<(typeof PAYLOADS)[T]>;
export type ParsedPayload<T extends TransitionId> = z.output<(typeof PAYLOADS)[T]>;

// ─── Transition table ──────────────────────────────────────────────────────

/** Side effects the server action performs alongside the status change. */
export type SideEffect =
  | "create_evaluation"
  | "create_decision"
  | "create_eco"
  | "reset_eco_tasks"
  | "create_audit"
  | "set_closed_at"
  | "rebaseline_scis"
  | "release_locks"
  | "notify_requester"
  | "notify_ccas"
  | "notify_assignees"
  | "notify_reviewers"
  | "notify_auditors"
  | "notify_developers";

export type TransitionActor = "USER" | "SYSTEM";

export interface TransitionDef<T extends TransitionId = TransitionId> {
  id: T;
  label: string;
  from: readonly CrStatus[];
  to: CrStatus;
  actor: TransitionActor;
  /** Who may do it (checked via permissions.ts). SYSTEM transitions have none. */
  permission?: "cr.evaluate" | "cr.decide" | "eco.issue" | "cr.review" | "cr.audit" | "cr.withdraw";
  effects: readonly SideEffect[];
  activity: string;
  /** Short consequence shown in the confirmation dialog (spec §8). */
  consequence: string;
}

const NON_TERMINAL: readonly CrStatus[] = CR_STATUSES.filter((s) => !TERMINAL_CR_STATUSES.includes(s));

export const TRANSITIONS: { [T in TransitionId]: TransitionDef<T> } = {
  START_EVALUATION: {
    id: "START_EVALUATION",
    label: "Start evaluation",
    from: ["SUBMITTED"],
    to: "UNDER_EVALUATION",
    actor: "USER",
    permission: "cr.evaluate",
    effects: ["notify_requester"],
    activity: "cr.evaluation_started",
    consequence: "You become the evaluator and will prepare the change report.",
  },
  SUBMIT_EVALUATION: {
    id: "SUBMIT_EVALUATION",
    label: "Submit change report",
    from: ["UNDER_EVALUATION"],
    to: "PENDING_DECISION",
    actor: "USER",
    permission: "cr.evaluate",
    effects: ["create_evaluation", "notify_ccas"],
    activity: "cr.evaluated",
    consequence: "The change report goes to the Change Control Authority for a decision.",
  },
  APPROVE: {
    id: "APPROVE",
    label: "Approve",
    from: ["PENDING_DECISION"],
    to: "APPROVED",
    actor: "USER",
    permission: "cr.decide",
    effects: ["create_decision", "notify_requester"],
    activity: "cr.approved",
    consequence: "The change is approved. An engineering change order is needed before work starts.",
  },
  REJECT: {
    id: "REJECT",
    label: "Reject",
    from: ["PENDING_DECISION"],
    to: "REJECTED",
    actor: "USER",
    permission: "cr.decide",
    effects: ["create_decision", "notify_requester"],
    activity: "cr.rejected",
    consequence: "This is final. The requester is notified with your reason.",
  },
  DEFER: {
    id: "DEFER",
    label: "Defer",
    from: ["PENDING_DECISION"],
    to: "DEFERRED",
    actor: "USER",
    permission: "cr.decide",
    effects: ["create_decision", "notify_requester"],
    activity: "cr.deferred",
    consequence: "The decision is postponed until the revisit date.",
  },
  REOPEN: {
    id: "REOPEN",
    label: "Reopen for decision",
    from: ["DEFERRED"],
    to: "PENDING_DECISION",
    actor: "USER",
    permission: "cr.decide",
    effects: ["create_decision"],
    activity: "cr.reopened",
    consequence: "The change request returns to the decision queue.",
  },
  ISSUE_ECO: {
    id: "ISSUE_ECO",
    label: "Issue ECO",
    from: ["APPROVED"],
    to: "IN_PROGRESS",
    actor: "USER",
    permission: "eco.issue",
    effects: ["create_eco", "notify_assignees"],
    activity: "cr.eco_issued",
    consequence: "Assigned developers can now check out their SCIs and make the change.",
  },
  COMPLETE_WORK: {
    id: "COMPLETE_WORK",
    label: "All SCIs checked in",
    from: ["IN_PROGRESS"],
    to: "IN_REVIEW",
    actor: "SYSTEM",
    effects: ["notify_reviewers"],
    activity: "cr.ready_for_review",
    consequence: "Every ECO SCI is checked in; the change goes to technical review.",
  },
  APPROVE_REVIEW: {
    id: "APPROVE_REVIEW",
    label: "Approve review",
    from: ["IN_REVIEW"],
    to: "AUDIT",
    actor: "USER",
    permission: "cr.review",
    effects: ["notify_auditors"],
    activity: "cr.review_approved",
    consequence: "The change passes technical review and goes to configuration audit.",
  },
  REQUEST_CHANGES: {
    id: "REQUEST_CHANGES",
    label: "Request changes",
    from: ["IN_REVIEW"],
    to: "IN_PROGRESS",
    actor: "USER",
    permission: "cr.review",
    effects: ["reset_eco_tasks", "notify_assignees"],
    activity: "cr.changes_requested",
    consequence: "The ECO tasks reopen so the developers can check out and fix the SCIs.",
  },
  PASS_AUDIT: {
    id: "PASS_AUDIT",
    label: "Pass audit",
    from: ["AUDIT"],
    to: "CLOSED",
    actor: "USER",
    permission: "cr.audit",
    effects: ["create_audit", "set_closed_at", "rebaseline_scis", "notify_requester"],
    activity: "cr.closed",
    consequence: "The change request is closed and its SCIs return to baselined (read-only).",
  },
  FAIL_AUDIT: {
    id: "FAIL_AUDIT",
    label: "Fail audit",
    from: ["AUDIT"],
    to: "IN_PROGRESS",
    actor: "USER",
    permission: "cr.audit",
    effects: ["create_audit", "reset_eco_tasks", "notify_assignees"],
    activity: "cr.audit_failed",
    consequence: "The change goes back to the developers with your findings.",
  },
  WITHDRAW: {
    id: "WITHDRAW",
    label: "Withdraw",
    from: NON_TERMINAL,
    to: "WITHDRAWN",
    actor: "USER",
    permission: "cr.withdraw",
    effects: ["release_locks", "notify_developers"],
    activity: "cr.withdrawn",
    consequence: "This is final. Any checked-out SCIs are released without a new version.",
  },
};

export const TRANSITION_LIST: readonly TransitionDef[] = Object.values(TRANSITIONS);

// ─── Context & checks ──────────────────────────────────────────────────────

export interface CrSnapshot {
  status: CrStatus;
  requesterId: string;
}

/** Facts loaded from the DB that some guards need. */
export interface TransitionContext {
  /** Authors of the CR's versions in the current round (self-review ban, D3). */
  versionAuthorIds?: readonly string[];
  /** Version authors + ECO assignees on the CR (self-audit ban, D3). */
  workerIds?: readonly string[];
  /** COMPLETE_WORK: every ECO task is CHECKED_IN. */
  allTasksCheckedIn?: boolean;
  /** APPROVE_REVIEW: ECO SCIs still lacking an APPROVED review in the current round. */
  unreviewedSciIds?: readonly string[];
  /** PASS_AUDIT: checklist questions not yet answered. */
  unansweredAuditQuestions?: readonly number[];
  /** ISSUE_ECO: SCIs confirmed in the evaluation; every ECO task must target one of these. */
  affectedSciIds?: readonly string[];
  now?: Date;
}

export function isTerminal(status: CrStatus): boolean {
  return TERMINAL_CR_STATUSES.includes(status);
}

function permissionFor(def: TransitionDef, actor: Actor, cr: CrSnapshot, ctx: TransitionContext): PermissionResult {
  switch (def.permission) {
    case "cr.review":
      return can(actor, "cr.review", { authorIds: ctx.versionAuthorIds ?? [] });
    case "cr.audit":
      return can(actor, "cr.audit", { authorIds: ctx.workerIds ?? [] });
    case "cr.withdraw":
      return can(actor, "cr.withdraw", { requesterId: cr.requesterId });
    case undefined:
      return { allowed: false, code: "FORBIDDEN_ROLE", reason: "This step happens automatically." };
    default:
      return can(actor, def.permission, {});
  }
}

/** Transitions the actor may attempt from the CR's current state (for buttons and Kanban drop targets). */
export function getAllowedTransitions(cr: CrSnapshot, actor: Actor, ctx: TransitionContext = {}): TransitionDef[] {
  return TRANSITION_LIST.filter(
    (t) => t.actor === "USER" && t.from.includes(cr.status) && permissionFor(t, actor, cr, ctx).allowed,
  );
}

/** Transitions that lead from one state to another (Kanban drag `from` column → `to` column). */
export function transitionsBetween(from: CrStatus, to: CrStatus): TransitionDef[] {
  return TRANSITION_LIST.filter((t) => t.from.includes(from) && t.to === to);
}

function guard(id: TransitionId, payload: unknown, ctx: TransitionContext) {
  const now = ctx.now ?? new Date();
  switch (id) {
    case "DEFER": {
      const { revisitDate } = payload as ParsedPayload<"DEFER">;
      if (revisitDate.getTime() <= now.getTime()) throw new DomainError("VALIDATION", "The revisit date must be in the future.");
      break;
    }
    case "ISSUE_ECO": {
      const { tasks } = payload as ParsedPayload<"ISSUE_ECO">;
      const ids = tasks.map((t) => t.sciId);
      if (new Set(ids).size !== ids.length) throw new DomainError("VALIDATION", "Each SCI can appear only once in an ECO.");
      if (ctx.affectedSciIds) {
        const outside = ids.filter((s) => !ctx.affectedSciIds!.includes(s));
        if (outside.length) throw new DomainError("VALIDATION", "ECO tasks must target SCIs confirmed in the evaluation.", { outside });
      }
      break;
    }
    case "COMPLETE_WORK":
      if (!ctx.allTasksCheckedIn) throw new DomainError("VALIDATION", "Every ECO SCI must be checked in first.");
      break;
    case "APPROVE_REVIEW":
      if (ctx.unreviewedSciIds?.length) {
        throw new DomainError("VALIDATION", "Every changed SCI needs an approved review first.", { unreviewedSciIds: ctx.unreviewedSciIds });
      }
      break;
    case "PASS_AUDIT":
      if (ctx.unansweredAuditQuestions?.length) {
        throw new DomainError("VALIDATION", "Answer every audit question first.", { unanswered: ctx.unansweredAuditQuestions });
      }
      break;
  }
}

/**
 * Validates a transition end-to-end and returns the parsed payload and target state.
 * Throws DomainError(INVALID_TRANSITION | VALIDATION) or PermissionError (role / self-review / self-audit).
 * Pass `actor: "SYSTEM"` for automatic transitions.
 */
export function assertTransition<T extends TransitionId>(
  id: T,
  cr: CrSnapshot,
  actor: Actor | "SYSTEM",
  payload: TransitionPayload<T>,
  ctx: TransitionContext = {},
): { def: TransitionDef<T>; to: CrStatus; payload: ParsedPayload<T> } {
  const def = TRANSITIONS[id] as TransitionDef<T>;
  if (!def.from.includes(cr.status)) {
    throw new DomainError("INVALID_TRANSITION", `Can't "${def.label.toLowerCase()}" a change request that is ${cr.status.replaceAll("_", " ").toLowerCase()}.`);
  }
  if (actor === "SYSTEM") {
    if (def.actor !== "SYSTEM") throw new DomainError("INVALID_TRANSITION", `"${def.label}" must be done by a person.`);
  } else {
    if (def.actor === "SYSTEM") throw new DomainError("INVALID_TRANSITION", `"${def.label}" happens automatically.`);
    const perm = permissionFor(def, actor, cr, ctx);
    if (!perm.allowed) throw new PermissionError(perm.code, perm.reason);
  }
  const parsed = PAYLOADS[id].safeParse(payload);
  if (!parsed.success) throw new DomainError("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid input.", parsed.error.issues);
  guard(id, parsed.data, ctx);
  return { def, to: def.to, payload: parsed.data as ParsedPayload<T> };
}

/** Lifecycle order used by the stepper on the CR page (happy path). */
export const LIFECYCLE: readonly CrStatus[] = [
  "SUBMITTED",
  "UNDER_EVALUATION",
  "PENDING_DECISION",
  "APPROVED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "AUDIT",
  "CLOSED",
];
