/**
 * "My queue" (spec §5.7): what is waiting on this user, derived from the workflow rules so it is
 * role-aware and respects the self-review / self-audit bans.
 */
import type { Actor } from "./permissions";
import type { CrStatus, EcoTaskStatus } from "./types";
import { getAllowedTransitions, type TransitionContext, type TransitionId } from "./workflow";

export type QueueKind = "evaluate" | "decide" | "issue_eco" | "work" | "review" | "audit" | "revisit";

export interface QueueItem {
  kind: QueueKind;
  crId: string;
  crNumber: number;
  title: string;
  /** What the user should do, e.g. "Evaluate", "Check in SCI-SRC-005". */
  action: string;
  since: Date;
  taskId?: string;
}

export interface QueueCr {
  id: string;
  number: number;
  title: string;
  status: CrStatus;
  requesterId: string;
  updatedAt: Date;
  revisitDate?: Date | null;
  ctx: TransitionContext;
}

export interface QueueTask {
  id: string;
  crId: string;
  crNumber: number;
  crTitle: string;
  crStatus: CrStatus;
  sciKey: string;
  assigneeId: string;
  status: EcoTaskStatus;
  dueDate: Date;
}

const KIND_FOR: Partial<Record<TransitionId, [QueueKind, string]>> = {
  START_EVALUATION: ["evaluate", "Start evaluation"],
  SUBMIT_EVALUATION: ["evaluate", "Finish the change report"],
  APPROVE: ["decide", "Decide"],
  ISSUE_ECO: ["issue_eco", "Issue the ECO"],
  APPROVE_REVIEW: ["review", "Review the changes"],
  PASS_AUDIT: ["audit", "Audit the change"],
  REOPEN: ["revisit", "Revisit the deferred decision"],
};

export function buildQueue(actor: Actor, crs: readonly QueueCr[], tasks: readonly QueueTask[], now: Date): QueueItem[] {
  const items: QueueItem[] = [];
  for (const cr of crs) {
    const allowed = getAllowedTransitions({ status: cr.status, requesterId: cr.requesterId }, actor, cr.ctx).map((t) => t.id);
    const hit = allowed.map((t) => KIND_FOR[t]).find((k) => k !== undefined);
    if (!hit) continue;
    // A deferred CR only needs attention once its revisit date has arrived.
    if (hit[0] === "revisit" && cr.revisitDate && cr.revisitDate > now) continue;
    items.push({ kind: hit[0], crId: cr.id, crNumber: cr.number, title: cr.title, action: hit[1], since: cr.updatedAt });
  }
  for (const t of tasks) {
    if (t.assigneeId !== actor.id || t.status === "CHECKED_IN" || t.crStatus !== "IN_PROGRESS") continue;
    items.push({
      kind: "work",
      crId: t.crId,
      crNumber: t.crNumber,
      title: t.crTitle,
      action: t.status === "CHECKED_OUT" ? `Check in ${t.sciKey}` : `Check out ${t.sciKey}`,
      since: t.dueDate,
      taskId: t.id,
    });
  }
  return items.sort((a, b) => a.since.getTime() - b.since.getTime());
}
