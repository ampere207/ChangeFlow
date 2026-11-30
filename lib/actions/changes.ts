"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { projectAction, type ProjectActionContext } from "./_action";
import * as svc from "@/lib/services/change-control";
import type { ServiceCtx } from "@/lib/services/context";
import { CHANGE_TYPES, DECISION_KINDS, PRIORITIES, RISK_LEVELS } from "@/lib/core/types";

const id = z.string().min(1);

function service<I>(c: ProjectActionContext<I>): ServiceCtx {
  return { tx: c.tx, projectId: c.projectId, user: c.user, actor: c.actor, now: new Date() };
}
const refresh = (projectId: string) => revalidatePath(`/p/${projectId}`, "layout");

export const submitChangeRequest = projectAction(
  z.object({
    projectId: id,
    title: z.string().trim().min(5, "Give the change a title of at least 5 characters.").max(140),
    description: z.string().trim().min(10, "Describe the change (at least 10 characters).").max(10_000),
    reason: z.string().trim().min(5, "Explain why the change is needed.").max(5_000),
    type: z.enum(CHANGE_TYPES),
    priority: z.enum(PRIORITIES),
    relatedSciIds: z.array(id).max(50).default([]),
  }),
  async (c) => {
    const { projectId: _p, ...input } = c.input;
    const res = await svc.createChangeRequest(service(c), input);
    refresh(c.projectId);
    return res;
  },
);

const crOnly = z.object({ projectId: id, crId: id });

export const startEvaluation = projectAction(crOnly, async (c) => {
  await svc.startEvaluation(service(c), c.input.crId);
  refresh(c.projectId);
  return { ok: true };
});

export const submitEvaluation = projectAction(
  z.object({
    projectId: id,
    crId: id,
    affectedSciIds: z.array(id),
    effortDays: z.number(),
    riskLevel: z.enum(RISK_LEVELS),
    riskDescription: z.string(),
    impactSummary: z.string(),
    testingNeeded: z.array(z.string()).default([]),
    alternatives: z.array(z.string()).default([]),
    aiAssisted: z.boolean().default(false),
    effortRange: z.object({ low: z.number(), likely: z.number(), high: z.number() }).nullable().optional(),
  }),
  async (c) => {
    const { projectId: _p, crId, ...input } = c.input;
    await svc.submitEvaluation(service(c), crId, input);
    refresh(c.projectId);
    return { ok: true };
  },
);

const ecoTask = z.object({ sciId: id, assigneeId: z.string(), description: z.string(), dueDate: z.string() });

export const decideChangeRequest = projectAction(
  z.object({
    projectId: id,
    crId: id,
    decision: z.enum(DECISION_KINDS),
    comment: z.string().default(""),
    revisitDate: z.string().nullable().optional(),
    /** With decision APPROVE: issue the ECO in the same transaction (EXECUTION_PLAN D2). */
    ecoTasks: z.array(ecoTask).optional(),
  }),
  async (c) => {
    const { crId, decision, comment, revisitDate, ecoTasks } = c.input;
    if (decision === "APPROVE" && ecoTasks?.length) await svc.approveAndIssueEco(service(c), crId, comment, ecoTasks);
    else await svc.decide(service(c), crId, { decision, comment, revisitDate });
    refresh(c.projectId);
    return { ok: true };
  },
);

export const issueEco = projectAction(z.object({ projectId: id, crId: id, tasks: z.array(ecoTask) }), async (c) => {
  await svc.issueEco(service(c), c.input.crId, c.input.tasks);
  refresh(c.projectId);
  return { ok: true };
});

const taskOnly = z.object({ projectId: id, taskId: id });

export const checkOutTask = projectAction(taskOnly, async (c) => {
  await svc.checkOut(service(c), c.input.taskId);
  refresh(c.projectId);
  return { ok: true };
});

export const saveWorkingCopy = projectAction(z.object({ projectId: id, taskId: id, content: z.string().max(500_000) }), async (c) => {
  await svc.saveWorkingCopy(service(c), c.input.taskId, c.input.content);
  return { savedAt: new Date().toISOString() };
});

export const checkInTask = projectAction(
  z.object({ projectId: id, taskId: id, changeSummary: z.string().max(500), content: z.string().max(500_000) }),
  async (c) => {
    const res = await svc.checkIn(service(c), c.input.taskId, c.input.changeSummary, c.input.content);
    refresh(c.projectId);
    return res;
  },
);

export const forceReleaseLock = projectAction(z.object({ projectId: id, sciId: id }), async (c) => {
  await svc.forceRelease(service(c), c.input.sciId);
  refresh(c.projectId);
  return { ok: true };
});

export const reviewChange = projectAction(
  z.object({ projectId: id, crId: id, sciId: id, verdict: z.enum(["APPROVED", "CHANGES_REQUESTED"]), comment: z.string().max(5_000).default("") }),
  async (c) => {
    const { crId, ...input } = c.input;
    const res = await svc.reviewSci(service(c), crId, input);
    refresh(c.projectId);
    return res;
  },
);

const answer = z.object({ value: z.enum(["YES", "NO", "NA"]), note: z.string().max(2_000).optional() });

export const submitAudit = projectAction(
  z.object({
    projectId: id,
    crId: id,
    result: z.enum(["PASS", "FAIL"]),
    answers: z.record(z.string(), answer),
    findings: z.string().max(5_000).optional(),
  }),
  async (c) => {
    await svc.submitAudit(service(c), c.input.crId, { result: c.input.result, answers: c.input.answers, findings: c.input.findings });
    refresh(c.projectId);
    return { ok: true };
  },
);

export const auditBaseline = projectAction(z.object({ projectId: id, baselineId: id }), async (c) => {
  const res = await svc.auditBaseline(service(c), c.input.baselineId);
  refresh(c.projectId);
  return res;
});

export const withdrawChangeRequest = projectAction(z.object({ projectId: id, crId: id, comment: z.string().max(2_000).default("") }), async (c) => {
  await svc.withdraw(service(c), c.input.crId, c.input.comment);
  refresh(c.projectId);
  return { ok: true };
});

export const commentOnChangeRequest = projectAction(z.object({ projectId: id, crId: id, body: z.string() }), async (c) => {
  const res = await svc.addComment(service(c), c.input.crId, c.input.body);
  revalidatePath(`/p/${c.projectId}/changes/${c.input.crId}`);
  return res;
});
