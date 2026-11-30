import "server-only";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/core/permissions";
import type { ChangeType, CrStatus, Priority } from "@/lib/core/types";
import { getAllowedTransitions, type TransitionContext, type TransitionId } from "@/lib/core/workflow";

export interface CrCard {
  id: string;
  number: number;
  title: string;
  type: ChangeType;
  priority: Priority;
  status: CrStatus;
  requester: { id: string; name: string; avatarColor: string };
  affectedCount: number;
  createdAt: string;
  updatedAt: string;
  /** Transitions this user may attempt (drives Kanban drop targets). */
  allowed: TransitionId[];
}

/** Light per-CR context for getAllowedTransitions (self-review/audit bans) without N queries. */
async function contexts(crIds: string[]) {
  const [versions, tasks] = await Promise.all([
    prisma.sciVersion.findMany({ where: { crId: { in: crIds } }, select: { id: true, crId: true, authorId: true } }),
    prisma.ecoTask.findMany({ where: { eco: { crId: { in: crIds } } }, select: { assigneeId: true, newVersionId: true, eco: { select: { crId: true } } } }),
  ]);
  const out = new Map<string, TransitionContext>();
  for (const crId of crIds) {
    const v = versions.filter((x) => x.crId === crId);
    const t = tasks.filter((x) => x.eco.crId === crId);
    const roundIds = t.map((x) => x.newVersionId).filter(Boolean);
    out.set(crId, {
      versionAuthorIds: [...new Set(v.filter((x) => roundIds.includes(x.id)).map((x) => x.authorId))],
      workerIds: [...new Set([...v.map((x) => x.authorId), ...t.map((x) => x.assigneeId)])],
    });
  }
  return out;
}

export async function listChangeRequests(projectId: string, actor: Actor): Promise<CrCard[]> {
  const crs = await prisma.changeRequest.findMany({
    where: { projectId },
    include: { requester: { select: { id: true, name: true, avatarColor: true } }, evaluation: { select: { affectedSciIds: true } } },
    orderBy: { number: "desc" },
  });
  const ctx = await contexts(crs.map((c) => c.id));
  return crs.map((c) => ({
    id: c.id,
    number: c.number,
    title: c.title,
    type: c.type,
    priority: c.priority,
    status: c.status,
    requester: c.requester,
    affectedCount: c.evaluation?.affectedSciIds.length ?? c.relatedSciIds.length,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    allowed: getAllowedTransitions({ status: c.status, requesterId: c.requesterId }, actor, ctx.get(c.id)).map((t) => t.id),
  }));
}

export async function getChangeRequest(projectId: string, crId: string) {
  return prisma.changeRequest.findFirst({
    where: { id: crId, projectId },
    include: {
      requester: { select: { id: true, name: true, avatarColor: true } },
      evaluation: { include: { evaluator: { select: { id: true, name: true, avatarColor: true } } } },
      decisions: { include: { decider: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "asc" } },
      eco: {
        include: {
          issuedBy: { select: { name: true } },
          tasks: {
            include: {
              sci: { include: { checkedOutBy: { select: { id: true, name: true } }, currentVersion: { select: { id: true, version: true } } } },
              assignee: { select: { id: true, name: true, avatarColor: true } },
              newVersion: { select: { id: true, version: true, parentVersionId: true, authorId: true, changeSummary: true, createdAt: true } },
            },
            orderBy: { sci: { key: "asc" } },
          },
        },
      },
      reviews: { include: { reviewer: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "asc" } },
      audits: { include: { auditor: { select: { name: true, avatarColor: true } } }, orderBy: { createdAt: "asc" } },
      comments: { include: { author: { select: { id: true, name: true, avatarColor: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
}
export type CrDetail = NonNullable<Awaited<ReturnType<typeof getChangeRequest>>>;

/** Same context the services use, for the CR page's buttons. */
export async function crTransitionContext(cr: CrDetail): Promise<TransitionContext> {
  const versions = await prisma.sciVersion.findMany({ where: { crId: cr.id }, select: { id: true, authorId: true } });
  const tasks = cr.eco?.tasks ?? [];
  const roundIds = tasks.map((t) => t.newVersionId).filter(Boolean);
  const approved = new Set(cr.reviews.filter((r) => r.round === cr.reviewRound && r.verdict === "APPROVED").map((r) => r.sciId));
  return {
    versionAuthorIds: [...new Set(versions.filter((v) => roundIds.includes(v.id)).map((v) => v.authorId))],
    workerIds: [...new Set([...versions.map((v) => v.authorId), ...tasks.map((t) => t.assigneeId)])],
    allTasksCheckedIn: tasks.length > 0 && tasks.every((t) => t.status === "CHECKED_IN"),
    unreviewedSciIds: tasks.map((t) => t.sciId).filter((s) => !approved.has(s)),
    affectedSciIds: cr.evaluation?.affectedSciIds,
  };
}

/** Activity for one CR: events on the CR itself plus SCI/version events tagged with its id. */
export async function crActivity(projectId: string, crId: string) {
  return prisma.activityEvent.findMany({
    where: { projectId, OR: [{ entityId: crId }, { meta: { path: ["crId"], equals: crId } }] },
    include: { actor: { select: { name: true, avatarColor: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

export async function projectMembers(projectId: string) {
  const m = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true, avatarColor: true } } },
    orderBy: { user: { name: "asc" } },
  });
  return m.map((x) => ({ ...x.user, roles: x.roles }));
}
