/**
 * Change control (spec §5.4–5.6): the only code that changes a CR, an ECO, a lock or an audit.
 * Every function validates with lib/core (permissions + workflow) and writes the ActivityEvent and
 * notifications in the same transaction as the change.
 */
import type { Prisma, Role } from "@prisma/client";
import { notify, recordActivity } from "@/lib/activity";
import { runAutoChecks, runBaselineAudit, validateAuditSubmission, type AuditAnswers } from "@/lib/core/audit";
import { DomainError } from "@/lib/core/errors";
import { assertCan } from "@/lib/core/permissions";
import { formatCrNumber, type CrStatus, type DecisionKind } from "@/lib/core/types";
import { nextVersionNumber, parseVersion } from "@/lib/core/versioning";
import {
  assertTransition,
  evaluationSchema,
  type ParsedPayload,
  type TransitionContext,
  type TransitionId,
  type TransitionPayload,
} from "@/lib/core/workflow";
import { nextCounter } from "@/lib/keys";
import type { ServiceCtx } from "./context";

type Tx = Prisma.TransactionClient;
const crLink = (projectId: string, crId: string, tab?: string) => `/p/${projectId}/changes/${crId}${tab ? `?tab=${tab}` : ""}`;

// ─── Loading & context ─────────────────────────────────────────────────────

async function loadCr(ctx: ServiceCtx, crId: string) {
  const cr = await ctx.tx.changeRequest.findFirst({
    where: { id: crId, projectId: ctx.projectId },
    include: {
      evaluation: true,
      eco: { include: { tasks: { include: { sci: true } } } },
    },
  });
  if (!cr) throw new DomainError("NOT_FOUND", "Change request not found.");
  return cr;
}
type LoadedCr = Awaited<ReturnType<typeof loadCr>>;

/** DB facts the workflow guards need (self-review/audit bans, completion checks). */
async function transitionContext(tx: Tx, cr: LoadedCr, now: Date): Promise<TransitionContext> {
  const tasks = cr.eco?.tasks ?? [];
  const versions = await tx.sciVersion.findMany({ where: { crId: cr.id }, select: { authorId: true, id: true } });
  const roundVersionIds = tasks.map((t) => t.newVersionId).filter((v): v is string => !!v);
  const roundAuthors = versions.filter((v) => roundVersionIds.includes(v.id)).map((v) => v.authorId);
  const approved = await tx.review.findMany({
    where: { crId: cr.id, round: cr.reviewRound, verdict: "APPROVED" },
    select: { sciId: true },
  });
  const approvedIds = new Set(approved.map((r) => r.sciId));
  return {
    versionAuthorIds: [...new Set(roundAuthors)],
    workerIds: [...new Set([...versions.map((v) => v.authorId), ...tasks.map((t) => t.assigneeId)])],
    allTasksCheckedIn: tasks.length > 0 && tasks.every((t) => t.status === "CHECKED_IN"),
    unreviewedSciIds: tasks.map((t) => t.sciId).filter((s) => !approvedIds.has(s)),
    affectedSciIds: cr.evaluation?.affectedSciIds,
    now,
  };
}

async function membersWithRoles(tx: Tx, projectId: string, roles: Role[]) {
  const m = await tx.projectMember.findMany({ where: { projectId, roles: { hasSome: roles } }, select: { userId: true } });
  return m.map((x) => x.userId);
}

/** Validate + apply a status change and record its activity event. */
async function transition<T extends TransitionId>(
  ctx: ServiceCtx,
  cr: LoadedCr,
  id: T,
  payload: TransitionPayload<T>,
  opts: { system?: boolean; extra?: Partial<TransitionContext>; data?: Prisma.ChangeRequestUpdateInput; summary?: string } = {},
) {
  const tctx = { ...(await transitionContext(ctx.tx, cr, ctx.now)), ...opts.extra };
  const res = assertTransition(id, { status: cr.status as CrStatus, requesterId: cr.requesterId }, opts.system ? "SYSTEM" : ctx.actor, payload, tctx);
  await ctx.tx.changeRequest.update({
    where: { id: cr.id },
    data: { status: res.to, updatedAt: ctx.now, ...opts.data },
  });
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: res.def.activity,
    entityType: "CR",
    entityId: cr.id,
    summary: opts.summary ?? `${opts.system ? "ChangeFlow" : ctx.user.name}: ${formatCrNumber(cr.number)} ${res.def.label.toLowerCase()} → ${res.to.replaceAll("_", " ").toLowerCase()}`,
    meta: { crId: cr.id, from: cr.status, to: res.to, transition: id },
    createdAt: ctx.now,
  });
  cr.status = res.to;
  return res;
}

const prevSciStatus = async (tx: Tx, sciId: string) =>
  (await tx.baselineItem.count({ where: { sciId } })) > 0 ? ("BASELINED" as const) : ("UNDER_REVIEW" as const);

// ─── Submit ─────────────────────────────────────────────────────────────────

export interface NewCrInput {
  title: string;
  description: string;
  reason: string;
  type: "CORRECTIVE" | "ADAPTIVE" | "PERFECTIVE" | "PREVENTIVE";
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  relatedSciIds: string[];
}

export async function createChangeRequest(ctx: ServiceCtx, input: NewCrInput) {
  assertCan(ctx.actor, "cr.create", {});
  const related = [...new Set(input.relatedSciIds)];
  if (related.length) {
    const n = await ctx.tx.sci.count({ where: { projectId: ctx.projectId, id: { in: related } } });
    if (n !== related.length) throw new DomainError("VALIDATION", "Some related SCIs don't belong to this project.");
  }
  const number = await nextCounter(ctx.tx, ctx.projectId, "CR");
  const cr = await ctx.tx.changeRequest.create({
    data: { ...input, relatedSciIds: related, projectId: ctx.projectId, number, requesterId: ctx.user.id, createdAt: ctx.now, updatedAt: ctx.now },
  });
  const key = formatCrNumber(number);
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: "cr.submitted",
    entityType: "CR",
    entityId: cr.id,
    summary: `${ctx.user.name} submitted ${key} “${input.title}”`,
    meta: { crId: cr.id, type: input.type, priority: input.priority },
    createdAt: ctx.now,
  });
  await notify(
    ctx.tx,
    await membersWithRoles(ctx.tx, ctx.projectId, ["DEVELOPER"]),
    { projectId: ctx.projectId, type: "cr.submitted", title: `${key} needs evaluation: ${input.title}`, link: crLink(ctx.projectId, cr.id), createdAt: ctx.now },
    ctx.user.id,
  );
  return { id: cr.id, number };
}

// ─── Evaluation ─────────────────────────────────────────────────────────────

export async function startEvaluation(ctx: ServiceCtx, crId: string) {
  const cr = await loadCr(ctx, crId);
  await transition(ctx, cr, "START_EVALUATION", {}, { summary: `${ctx.user.name} started evaluating ${formatCrNumber(cr.number)}` });
  await notify(
    ctx.tx,
    [cr.requesterId],
    { projectId: ctx.projectId, type: "cr.evaluation_started", title: `${ctx.user.name} is evaluating ${formatCrNumber(cr.number)}`, link: crLink(ctx.projectId, cr.id), createdAt: ctx.now },
    ctx.user.id,
  );
}

export type EvaluationInput = TransitionPayload<"SUBMIT_EVALUATION"> & {
  aiAssisted?: boolean;
  effortRange?: { low: number; likely: number; high: number } | null;
};

export async function submitEvaluation(ctx: ServiceCtx, crId: string, input: EvaluationInput) {
  const cr = await loadCr(ctx, crId);
  const parsed = evaluationSchema.parse(input);
  const n = await ctx.tx.sci.count({ where: { projectId: ctx.projectId, id: { in: parsed.affectedSciIds } } });
  if (n !== new Set(parsed.affectedSciIds).size) throw new DomainError("VALIDATION", "Some affected SCIs don't belong to this project.");
  const res = await transition(ctx, cr, "SUBMIT_EVALUATION", input, {
    summary: `${ctx.user.name} submitted the change report for ${formatCrNumber(cr.number)} (${parsed.effortDays} person-days, ${parsed.riskLevel.toLowerCase()} risk)`,
  });
  const p = res.payload as ParsedPayload<"SUBMIT_EVALUATION">;
  await ctx.tx.evaluation.create({
    data: {
      crId: cr.id,
      evaluatorId: ctx.user.id,
      affectedSciIds: [...new Set(p.affectedSciIds)],
      effortDays: p.effortDays,
      effortRange: input.effortRange ?? undefined,
      riskLevel: p.riskLevel,
      riskDescription: p.riskDescription,
      impactSummary: p.impactSummary,
      testingNeeded: p.testingNeeded,
      alternatives: p.alternatives,
      aiAssisted: input.aiAssisted ?? false,
      createdAt: ctx.now,
    },
  });
  await notify(
    ctx.tx,
    await membersWithRoles(ctx.tx, ctx.projectId, ["CCA"]),
    { projectId: ctx.projectId, type: "cr.pending_decision", title: `${formatCrNumber(cr.number)} is waiting for a decision`, link: crLink(ctx.projectId, cr.id, "decision"), createdAt: ctx.now },
    ctx.user.id,
  );
}

// ─── Decision & ECO ─────────────────────────────────────────────────────────

export interface DecisionInput {
  decision: DecisionKind;
  comment?: string;
  revisitDate?: Date | string | null;
}

const DECISION_TRANSITION: Record<DecisionKind, TransitionId> = { APPROVE: "APPROVE", REJECT: "REJECT", DEFER: "DEFER", REOPEN: "REOPEN" };

export async function decide(ctx: ServiceCtx, crId: string, input: DecisionInput) {
  const cr = await loadCr(ctx, crId);
  const id = DECISION_TRANSITION[input.decision];
  const payload = { comment: input.comment ?? "", ...(input.revisitDate ? { revisitDate: input.revisitDate } : {}) };
  const key = formatCrNumber(cr.number);
  const verb = { APPROVE: "approved", REJECT: "rejected", DEFER: "deferred", REOPEN: "reopened" }[input.decision];
  const res = await transition(ctx, cr, id, payload as never, { summary: `${ctx.user.name} ${verb} ${key}${input.comment ? `: ${input.comment}` : ""}` });
  const p = res.payload as { comment: string; revisitDate?: Date };
  await ctx.tx.decision.create({
    data: { crId: cr.id, deciderId: ctx.user.id, decision: input.decision, comment: p.comment, revisitDate: p.revisitDate ?? null, createdAt: ctx.now },
  });
  if (input.decision !== "REOPEN") {
    await notify(
      ctx.tx,
      [cr.requesterId, ...(cr.evaluation ? [cr.evaluation.evaluatorId] : [])],
      { projectId: ctx.projectId, type: `cr.${verb}`, title: `${key} was ${verb} by ${ctx.user.name}`, link: crLink(ctx.projectId, cr.id, "decision"), createdAt: ctx.now },
      ctx.user.id,
    );
  }
}

export interface EcoTaskInput {
  sciId: string;
  assigneeId: string;
  description: string;
  dueDate: Date | string;
}

export async function issueEco(ctx: ServiceCtx, crId: string, tasks: EcoTaskInput[]) {
  const cr = await loadCr(ctx, crId);
  // Validate references before the state change.
  const scis = await ctx.tx.sci.findMany({ where: { projectId: ctx.projectId, id: { in: tasks.map((t) => t.sciId) } } });
  const drafts = scis.filter((s) => s.status === "DRAFT");
  if (drafts.length) throw new DomainError("VALIDATION", `Draft items don't need an ECO — edit them directly: ${drafts.map((s) => s.key).join(", ")}.`);
  const devs = await membersWithRoles(ctx.tx, ctx.projectId, ["DEVELOPER"]);
  const notDev = tasks.filter((t) => !devs.includes(t.assigneeId));
  if (notDev.length) throw new DomainError("VALIDATION", "ECO tasks can only be assigned to developers of this project.");

  const res = await transition(ctx, cr, "ISSUE_ECO", { tasks }, { summary: `${ctx.user.name} issued the ECO for ${formatCrNumber(cr.number)} (${tasks.length} SCI task${tasks.length === 1 ? "" : "s"})` });
  const parsed = (res.payload as ParsedPayload<"ISSUE_ECO">).tasks;
  await ctx.tx.eco.create({
    data: {
      crId: cr.id,
      issuedById: ctx.user.id,
      createdAt: ctx.now,
      tasks: { create: parsed.map((t) => ({ sciId: t.sciId, assigneeId: t.assigneeId, description: t.description, dueDate: t.dueDate })) },
    },
  });
  await notify(
    ctx.tx,
    parsed.map((t) => t.assigneeId),
    { projectId: ctx.projectId, type: "eco.assigned", title: `You have ECO work on ${formatCrNumber(cr.number)}`, link: crLink(ctx.projectId, cr.id, "work"), createdAt: ctx.now },
    ctx.user.id,
  );
}

/** One-step "Approve & issue ECO" (EXECUTION_PLAN D2): both transitions in the caller's transaction. */
export async function approveAndIssueEco(ctx: ServiceCtx, crId: string, comment: string, tasks: EcoTaskInput[]) {
  await decide(ctx, crId, { decision: "APPROVE", comment });
  await issueEco(ctx, crId, tasks);
}

// ─── Check-out / working copy / check-in ────────────────────────────────────

async function loadTask(ctx: ServiceCtx, taskId: string) {
  const task = await ctx.tx.ecoTask.findFirst({
    where: { id: taskId, eco: { cr: { projectId: ctx.projectId } } },
    include: { eco: { include: { cr: true } }, sci: { include: { currentVersion: true, checkedOutBy: { select: { name: true } } } } },
  });
  if (!task) throw new DomainError("NOT_FOUND", "ECO task not found.");
  return task;
}

export async function checkOut(ctx: ServiceCtx, taskId: string) {
  const task = await loadTask(ctx, taskId);
  assertCan(ctx.actor, "sci.checkOut", { assigneeId: task.assigneeId });
  if (task.eco.cr.status !== "IN_PROGRESS") throw new DomainError("INVALID_TRANSITION", "Items can be checked out only while the change is in progress.");
  if (task.status !== "TODO") throw new DomainError("CONFLICT", "This task is already checked out or checked in.");

  // Atomic lock: only succeeds when nobody holds it (spec §8).
  const locked = await ctx.tx.sci.updateMany({
    where: { id: task.sciId, checkedOutById: null, status: { in: ["BASELINED", "UNDER_REVIEW"] } },
    data: { status: "CHECKED_OUT", checkedOutById: ctx.user.id, checkedOutAt: ctx.now, workingCopy: task.sci.currentVersion?.content ?? "" },
  });
  if (locked.count === 0) {
    const sci = await ctx.tx.sci.findUnique({ where: { id: task.sciId }, include: { checkedOutBy: { select: { name: true } } } });
    if (sci?.checkedOutBy && sci.checkedOutAt) {
      const at = sci.checkedOutAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      throw new DomainError("LOCKED", `Locked by ${sci.checkedOutBy.name} since ${at}.`);
    }
    throw new DomainError("CONFLICT", `${sci?.key ?? "This item"} can't be checked out while it is ${sci?.status.toLowerCase().replace("_", " ")}.`);
  }
  await ctx.tx.ecoTask.update({ where: { id: task.id }, data: { status: "CHECKED_OUT" } });
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: "sci.checked_out",
    entityType: "SCI",
    entityId: task.sciId,
    summary: `${ctx.user.name} checked out ${task.sci.key} for ${formatCrNumber(task.eco.cr.number)}`,
    meta: { crId: task.eco.crId, taskId: task.id, key: task.sci.key },
    createdAt: ctx.now,
  });
}

export async function saveWorkingCopy(ctx: ServiceCtx, taskId: string, content: string) {
  const task = await loadTask(ctx, taskId);
  assertCan(ctx.actor, "sci.checkIn", { checkedOutById: task.sci.checkedOutById });
  if (task.status !== "CHECKED_OUT") throw new DomainError("CONFLICT", "This task isn't checked out.");
  await ctx.tx.sci.update({ where: { id: task.sciId }, data: { workingCopy: content } });
}

export async function checkIn(ctx: ServiceCtx, taskId: string, changeSummary: string, content?: string) {
  const task = await loadTask(ctx, taskId);
  assertCan(ctx.actor, "sci.checkIn", { checkedOutById: task.sci.checkedOutById });
  if (task.status !== "CHECKED_OUT") throw new DomainError("CONFLICT", "This task isn't checked out.");
  const summary = changeSummary.trim();
  if (summary.length < 3) throw new DomainError("VALIDATION", "Describe the change (at least 3 characters).");
  const newContent = content ?? task.sci.workingCopy ?? "";
  if (task.sci.currentVersion && task.sci.currentVersion.content === newContent) {
    throw new DomainError("VALIDATION", "The working copy is identical to the current version — make the change first.");
  }

  const existing = await ctx.tx.sciVersion.findMany({ where: { sciId: task.sciId }, select: { version: true, branch: true } });
  const number = nextVersionNumber(existing);
  const { major, minor } = parseVersion(number);
  const version = await ctx.tx.sciVersion.create({
    data: {
      sciId: task.sciId,
      version: number,
      major,
      minor,
      content: newContent,
      changeSummary: summary,
      authorId: ctx.user.id,
      parentVersionId: task.sci.currentVersionId,
      crId: task.eco.crId,
      ecoTaskId: task.id,
      createdAt: ctx.now,
    },
  });
  await ctx.tx.sci.update({
    where: { id: task.sciId },
    data: { currentVersionId: version.id, status: "UNDER_REVIEW", checkedOutById: null, checkedOutAt: null, workingCopy: null },
  });
  await ctx.tx.ecoTask.update({ where: { id: task.id }, data: { status: "CHECKED_IN", newVersionId: version.id } });
  const from = task.sci.currentVersion?.version ?? "—";
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: "sci.checked_in",
    entityType: "VERSION",
    entityId: version.id,
    summary: `${ctx.user.name} checked in ${task.sci.key} v${from} → v${number}: ${summary}`,
    meta: { crId: task.eco.crId, taskId: task.id, key: task.sci.key, from, to: number },
    createdAt: ctx.now,
  });

  // All ECO SCIs checked in → technical review (SYSTEM transition, D9).
  const cr = await loadCr(ctx, task.eco.crId);
  if (cr.eco!.tasks.every((t) => t.status === "CHECKED_IN")) {
    await transition(ctx, cr, "COMPLETE_WORK", {}, { system: true, summary: `${formatCrNumber(cr.number)}: every ECO item is checked in — ready for technical review` });
    await notify(
      ctx.tx,
      await membersWithRoles(ctx.tx, ctx.projectId, ["REVIEWER"]),
      { projectId: ctx.projectId, type: "cr.review_requested", title: `Review requested for ${formatCrNumber(cr.number)}`, link: crLink(ctx.projectId, cr.id, "review"), createdAt: ctx.now },
      ctx.user.id,
    );
  }
  return { version: number, from };
}

/** Admin override (spec §5.4): drops the lock and the unsaved working copy; the ECO task returns to TODO. */
export async function forceRelease(ctx: ServiceCtx, sciId: string) {
  assertCan(ctx.actor, "sci.forceRelease", {});
  const sci = await ctx.tx.sci.findFirst({ where: { id: sciId, projectId: ctx.projectId }, include: { checkedOutBy: true } });
  if (!sci) throw new DomainError("NOT_FOUND", "Configuration item not found.");
  if (!sci.checkedOutById) throw new DomainError("CONFLICT", `${sci.key} isn't checked out.`);
  await ctx.tx.sci.update({
    where: { id: sci.id },
    data: { status: await prevSciStatus(ctx.tx, sci.id), checkedOutById: null, checkedOutAt: null, workingCopy: null },
  });
  const tasks = await ctx.tx.ecoTask.findMany({ where: { sciId: sci.id, status: "CHECKED_OUT" }, include: { eco: true } });
  await ctx.tx.ecoTask.updateMany({ where: { id: { in: tasks.map((t) => t.id) } }, data: { status: "TODO" } });
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: "sci.lock_released",
    entityType: "SCI",
    entityId: sci.id,
    summary: `${ctx.user.name} force-released the lock ${sci.checkedOutBy?.name ?? "someone"} held on ${sci.key}`,
    meta: { key: sci.key, heldBy: sci.checkedOutById, crId: tasks[0]?.eco.crId ?? null },
    createdAt: ctx.now,
  });
  await notify(
    ctx.tx,
    [sci.checkedOutById],
    { projectId: ctx.projectId, type: "sci.lock_released", title: `${ctx.user.name} released your lock on ${sci.key}`, link: `/p/${ctx.projectId}/items/${sci.id}`, createdAt: ctx.now },
    ctx.user.id,
  );
}

// ─── Technical review ───────────────────────────────────────────────────────

export interface ReviewInput {
  sciId: string;
  verdict: "APPROVED" | "CHANGES_REQUESTED";
  comment?: string;
}

export async function reviewSci(ctx: ServiceCtx, crId: string, input: ReviewInput) {
  const cr = await loadCr(ctx, crId);
  if (cr.status !== "IN_REVIEW") throw new DomainError("INVALID_TRANSITION", "Reviews are recorded only while the change is in review.");
  const task = cr.eco?.tasks.find((t) => t.sciId === input.sciId);
  if (!task?.newVersionId) throw new DomainError("NOT_FOUND", "That item isn't part of this change's ECO.");
  const version = await ctx.tx.sciVersion.findUniqueOrThrow({ where: { id: task.newVersionId } });
  assertCan(ctx.actor, "cr.review", { authorIds: [version.authorId] });
  const comment = (input.comment ?? "").trim();
  if (input.verdict === "CHANGES_REQUESTED" && !comment) throw new DomainError("VALIDATION", "Describe the changes needed.");

  await ctx.tx.review.create({
    data: { crId: cr.id, sciId: input.sciId, versionId: version.id, reviewerId: ctx.user.id, round: cr.reviewRound, verdict: input.verdict, comment, createdAt: ctx.now },
  });
  const key = formatCrNumber(cr.number);
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: input.verdict === "APPROVED" ? "review.approved" : "review.changes_requested",
    entityType: "REVIEW",
    entityId: cr.id,
    summary: `${ctx.user.name} ${input.verdict === "APPROVED" ? "approved" : "requested changes to"} ${task.sci.key} v${version.version} (${key}, round ${cr.reviewRound})`,
    meta: { crId: cr.id, sciId: input.sciId, round: cr.reviewRound },
    createdAt: ctx.now,
  });

  if (input.verdict === "CHANGES_REQUESTED") {
    await transition(ctx, cr, "REQUEST_CHANGES", { comment }, { data: { reviewRound: { increment: 1 } } });
    await ctx.tx.ecoTask.updateMany({ where: { id: task.id }, data: { status: "TODO" } });
    await notify(
      ctx.tx,
      [task.assigneeId],
      { projectId: ctx.projectId, type: "review.changes_requested", title: `${ctx.user.name} requested changes to ${task.sci.key} (${key})`, link: crLink(ctx.projectId, cr.id, "work"), createdAt: ctx.now },
      ctx.user.id,
    );
    return { movedTo: "IN_PROGRESS" as const };
  }

  const tctx = await transitionContext(ctx.tx, cr, ctx.now);
  if (tctx.unreviewedSciIds!.length === 0) {
    await transition(ctx, cr, "APPROVE_REVIEW", {}, { extra: { versionAuthorIds: [version.authorId] } });
    await notify(
      ctx.tx,
      await membersWithRoles(ctx.tx, ctx.projectId, ["AUDITOR"]),
      { projectId: ctx.projectId, type: "cr.audit_pending", title: `${key} is ready for configuration audit`, link: crLink(ctx.projectId, cr.id, "audit"), createdAt: ctx.now },
      ctx.user.id,
    );
    return { movedTo: "AUDIT" as const };
  }
  return { movedTo: null };
}

// ─── Configuration audit ────────────────────────────────────────────────────

export async function auditInputs(tx: Tx, crId: string) {
  const cr = await tx.changeRequest.findUniqueOrThrow({ where: { id: crId }, include: { evaluation: true, eco: { include: { tasks: true } } } });
  const [versions, reviews] = await Promise.all([
    tx.sciVersion.findMany({ where: { crId }, select: { sciId: true, version: true, authorId: true, createdAt: true, changeSummary: true } }),
    tx.review.findMany({ where: { crId }, select: { sciId: true, verdict: true, round: true } }),
  ]);
  const checks = runAutoChecks({
    ecoSciIds: cr.eco?.tasks.map((t) => t.sciId) ?? [],
    versions,
    reviews,
    currentRound: cr.reviewRound,
    impactedSciIds: cr.evaluation?.affectedSciIds ?? [],
  });
  return { cr, checks };
}

export interface AuditInput {
  result: "PASS" | "FAIL";
  answers: AuditAnswers;
  findings?: string;
}

export async function submitAudit(ctx: ServiceCtx, crId: string, input: AuditInput) {
  const cr = await loadCr(ctx, crId);
  const { checks } = await auditInputs(ctx.tx, cr.id);
  // Role + self-audit + state checks first, so a wrong user gets a permission error rather than a validation one.
  const tctx = await transitionContext(ctx.tx, cr, ctx.now);
  if (cr.status !== "AUDIT") throw new DomainError("INVALID_TRANSITION", "Only changes in audit can be audited.");
  assertCan(ctx.actor, "cr.audit", { authorIds: tctx.workerIds ?? [] });
  validateAuditSubmission({ result: input.result, answers: input.answers, findings: input.findings, checks });

  const key = formatCrNumber(cr.number);
  await ctx.tx.audit.create({
    data: {
      crId: cr.id,
      auditorId: ctx.user.id,
      answers: input.answers as Prisma.InputJsonValue,
      autoChecks: checks as unknown as Prisma.InputJsonValue,
      result: input.result,
      findings: input.findings?.trim() || null,
      createdAt: ctx.now,
    },
  });
  const ecoSciIds = cr.eco?.tasks.map((t) => t.sciId) ?? [];
  if (input.result === "PASS") {
    await transition(ctx, cr, "PASS_AUDIT", { findings: input.findings }, { data: { closedAt: ctx.now }, summary: `${ctx.user.name} passed the audit — ${key} is closed` });
    await ctx.tx.sci.updateMany({ where: { id: { in: ecoSciIds }, status: "UNDER_REVIEW" }, data: { status: "BASELINED" } });
    await notify(
      ctx.tx,
      [cr.requesterId, ...(cr.eco?.tasks.map((t) => t.assigneeId) ?? [])],
      { projectId: ctx.projectId, type: "cr.closed", title: `${key} passed audit and is closed`, link: crLink(ctx.projectId, cr.id), createdAt: ctx.now },
      ctx.user.id,
    );
  } else {
    await transition(ctx, cr, "FAIL_AUDIT", { findings: input.findings ?? "" }, { data: { reviewRound: { increment: 1 } }, summary: `${ctx.user.name} failed the audit of ${key}: ${input.findings}` });
    await ctx.tx.ecoTask.updateMany({ where: { ecoId: cr.eco!.id }, data: { status: "TODO" } });
    await notify(
      ctx.tx,
      cr.eco?.tasks.map((t) => t.assigneeId) ?? [],
      { projectId: ctx.projectId, type: "cr.audit_failed", title: `${key} failed audit — rework needed`, link: crLink(ctx.projectId, cr.id, "audit"), createdAt: ctx.now },
      ctx.user.id,
    );
  }
}

export async function auditBaseline(ctx: ServiceCtx, baselineId: string) {
  assertCan(ctx.actor, "baseline.audit", {});
  const baseline = await ctx.tx.baseline.findFirst({ where: { id: baselineId, projectId: ctx.projectId }, include: { items: { include: { sci: true } } } });
  if (!baseline) throw new DomainError("NOT_FOUND", "Baseline not found.");
  const openCrs = await ctx.tx.changeRequest.findMany({
    where: { projectId: ctx.projectId, status: { notIn: ["CLOSED", "REJECTED", "WITHDRAWN"] } },
    include: { evaluation: { select: { affectedSciIds: true } } },
  });
  const openSciIds = [...new Set(openCrs.flatMap((c) => c.evaluation?.affectedSciIds ?? c.relatedSciIds))];
  const { result, issues } = runBaselineAudit(
    baseline.items.map((i) => ({ sciId: i.sciId, key: i.sci.key, status: i.sci.status })),
    openSciIds,
  );
  const audit = await ctx.tx.audit.create({
    data: {
      baselineId: baseline.id,
      auditorId: ctx.user.id,
      answers: {},
      autoChecks: { issues } as unknown as Prisma.InputJsonValue,
      result,
      findings: issues.length ? issues.map((i) => `${i.key}: ${i.problem.replaceAll("_", " ").toLowerCase()}`).join("; ") : null,
      createdAt: ctx.now,
    },
  });
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: "baseline.audited",
    entityType: "AUDIT",
    entityId: audit.id,
    summary: `${ctx.user.name} audited baseline “${baseline.name}”: ${result === "PASS" ? "passed" : `${issues.length} issue(s)`}`,
    meta: { baselineId: baseline.id, result },
    createdAt: ctx.now,
  });
  return { id: audit.id, result, issues };
}

// ─── Withdraw & comments ────────────────────────────────────────────────────

export async function withdraw(ctx: ServiceCtx, crId: string, comment = "") {
  const cr = await loadCr(ctx, crId);
  await transition(ctx, cr, "WITHDRAW", { comment }, { summary: `${ctx.user.name} withdrew ${formatCrNumber(cr.number)}${comment ? `: ${comment}` : ""}` });
  const locked = (cr.eco?.tasks ?? []).filter((t) => t.status === "CHECKED_OUT");
  for (const t of locked) {
    await ctx.tx.sci.update({
      where: { id: t.sciId },
      data: { status: await prevSciStatus(ctx.tx, t.sciId), checkedOutById: null, checkedOutAt: null, workingCopy: null },
    });
  }
  await notify(
    ctx.tx,
    [cr.requesterId, ...(cr.eco?.tasks.map((t) => t.assigneeId) ?? []), ...(cr.evaluation ? [cr.evaluation.evaluatorId] : [])],
    { projectId: ctx.projectId, type: "cr.withdrawn", title: `${formatCrNumber(cr.number)} was withdrawn`, link: crLink(ctx.projectId, cr.id), createdAt: ctx.now },
    ctx.user.id,
  );
}

export async function addComment(ctx: ServiceCtx, crId: string, body: string) {
  const cr = await loadCr(ctx, crId);
  assertCan(ctx.actor, "cr.comment", {});
  const text = body.trim();
  if (!text) throw new DomainError("VALIDATION", "Write a comment first.");
  if (text.length > 5000) throw new DomainError("VALIDATION", "Comments can be at most 5,000 characters.");
  const c = await ctx.tx.comment.create({ data: { crId: cr.id, authorId: ctx.user.id, body: text, createdAt: ctx.now } });
  await recordActivity(ctx.tx, {
    projectId: ctx.projectId,
    actorId: ctx.user.id,
    type: "cr.commented",
    entityType: "COMMENT",
    entityId: c.id,
    summary: `${ctx.user.name} commented on ${formatCrNumber(cr.number)}`,
    meta: { crId: cr.id },
    createdAt: ctx.now,
  });
  const participants = await ctx.tx.comment.findMany({ where: { crId: cr.id }, select: { authorId: true }, distinct: ["authorId"] });
  await notify(
    ctx.tx,
    [cr.requesterId, ...participants.map((p) => p.authorId)],
    { projectId: ctx.projectId, type: "cr.commented", title: `${ctx.user.name} commented on ${formatCrNumber(cr.number)}`, link: crLink(ctx.projectId, cr.id), createdAt: ctx.now },
    ctx.user.id,
  );
  return { id: c.id };
}

