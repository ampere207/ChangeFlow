import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/core/permissions";
import { buildQueue, type QueueCr, type QueueItem } from "@/lib/core/queue";
import type { TransitionContext } from "@/lib/core/workflow";

const OPEN = ["SUBMITTED", "UNDER_EVALUATION", "PENDING_DECISION", "APPROVED", "DEFERRED", "IN_PROGRESS", "IN_REVIEW", "AUDIT"] as const;

/** Items waiting on `actor` in one project. */
export const getMyQueue = cache(async (projectId: string, actor: Actor, now = new Date()): Promise<QueueItem[]> => {
  const crs = await prisma.changeRequest.findMany({
    where: { projectId, status: { in: [...OPEN] } },
    select: {
      id: true,
      number: true,
      title: true,
      status: true,
      requesterId: true,
      updatedAt: true,
      reviewRound: true,
      decisions: { where: { decision: "DEFER" }, orderBy: { createdAt: "desc" }, take: 1, select: { revisitDate: true } },
      reviews: { select: { sciId: true, round: true, verdict: true } },
      versions: { select: { id: true, authorId: true } },
      eco: { select: { tasks: { select: { id: true, sciId: true, assigneeId: true, status: true, dueDate: true, newVersionId: true, sci: { select: { key: true } } } } } },
    },
  });
  const qcrs: QueueCr[] = crs.map((c) => {
    const tasks = c.eco?.tasks ?? [];
    const roundIds = tasks.map((t) => t.newVersionId).filter(Boolean);
    const approved = new Set(c.reviews.filter((r) => r.round === c.reviewRound && r.verdict === "APPROVED").map((r) => r.sciId));
    const ctx: TransitionContext = {
      versionAuthorIds: [...new Set(c.versions.filter((v) => roundIds.includes(v.id)).map((v) => v.authorId))],
      workerIds: [...new Set([...c.versions.map((v) => v.authorId), ...tasks.map((t) => t.assigneeId)])],
      unreviewedSciIds: tasks.map((t) => t.sciId).filter((s) => !approved.has(s)),
    };
    return { id: c.id, number: c.number, title: c.title, status: c.status, requesterId: c.requesterId, updatedAt: c.updatedAt, revisitDate: c.decisions[0]?.revisitDate, ctx };
  });
  const tasks = crs.flatMap((c) =>
    (c.eco?.tasks ?? []).map((t) => ({
      id: t.id,
      crId: c.id,
      crNumber: c.number,
      crTitle: c.title,
      crStatus: c.status,
      sciKey: t.sci.key,
      assigneeId: t.assigneeId,
      status: t.status,
      dueDate: t.dueDate,
    })),
  );
  // A reviewer who already approved every item they may review this round has nothing left to do.
  return buildQueue(actor, qcrs, tasks, now).filter((i) => {
    if (i.kind !== "review") return true;
    const c = crs.find((x) => x.id === i.crId)!;
    const mine = new Set(c.versions.filter((v) => v.authorId === actor.id).map((v) => v.id));
    const reviewable = (c.eco?.tasks ?? []).filter((t) => t.newVersionId && !mine.has(t.newVersionId));
    return reviewable.some((t) => !c.reviews.some((r) => r.sciId === t.sciId && r.round === c.reviewRound && r.verdict === "APPROVED"));
  });
});

/** Sidebar badges: counts per project for the signed-in user. */
export async function queueCounts(memberships: { projectId: string; actor: Actor }[]) {
  const out: Record<string, { changes?: number; audits?: number }> = {};
  await Promise.all(
    memberships.map(async ({ projectId, actor }) => {
      const q = await getMyQueue(projectId, actor);
      out[projectId] = { changes: q.filter((i) => i.kind !== "audit").length, audits: q.filter((i) => i.kind === "audit").length };
    }),
  );
  return out;
}
