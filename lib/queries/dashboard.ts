import "server-only";
import { prisma } from "@/lib/db";
import {
  approvalRate,
  averageCycleTimeDays,
  averageDecisionTimeDays,
  changeVolatility,
  closedSince,
  countOutcomes,
  crsByPriority,
  crsByType,
  firstDecisionDates,
  openedVsClosedPerWeek,
  overdueTasks,
} from "@/lib/core/stats";
import { CHANGE_TYPES, PRIORITIES, type CrStatus } from "@/lib/core/types";

/** Lifecycle stages for the status donut (11 states fold into 5 legible groups). */
export const STAGES = [
  { id: "intake", label: "Awaiting evaluation", statuses: ["SUBMITTED", "UNDER_EVALUATION"] },
  { id: "decision", label: "Awaiting decision", statuses: ["PENDING_DECISION", "DEFERRED"] },
  { id: "work", label: "In work", statuses: ["APPROVED", "IN_PROGRESS", "IN_REVIEW", "AUDIT"] },
  { id: "closed", label: "Closed", statuses: ["CLOSED"] },
  { id: "stopped", label: "Rejected / withdrawn", statuses: ["REJECTED", "WITHDRAWN"] },
] as const satisfies readonly { id: string; label: string; statuses: readonly CrStatus[] }[];

export async function getDashboard(projectId: string, now = new Date()) {
  const since30 = new Date(now.getTime() - 30 * 86_400_000);
  const [crs, decisions, versions, scis, locked, tasks, lastBaseline] = await Promise.all([
    prisma.changeRequest.findMany({ where: { projectId }, select: { id: true, number: true, title: true, status: true, type: true, priority: true, createdAt: true, closedAt: true } }),
    prisma.decision.findMany({ where: { cr: { projectId } }, select: { crId: true, decision: true, createdAt: true } }),
    prisma.sciVersion.findMany({ where: { sci: { projectId }, createdAt: { gte: since30 } }, select: { sciId: true, createdAt: true } }),
    prisma.sci.findMany({ where: { projectId }, select: { id: true, key: true, name: true } }),
    prisma.sci.findMany({
      where: { projectId, checkedOutById: { not: null } },
      select: { id: true, key: true, name: true, checkedOutAt: true, checkedOutBy: { select: { name: true, avatarColor: true } } },
    }),
    prisma.ecoTask.findMany({
      where: { eco: { cr: { projectId } } },
      select: {
        id: true,
        status: true,
        dueDate: true,
        sci: { select: { key: true } },
        assignee: { select: { name: true, avatarColor: true } },
        eco: { select: { cr: { select: { id: true, number: true, status: true } } } },
      },
    }),
    prisma.baseline.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, createdAt: true } }),
  ]);

  const first = firstDecisionDates(decisions);
  const timings = crs.map((c) => ({ createdAt: c.createdAt, closedAt: c.closedAt, firstDecisionAt: first.get(c.id) ?? null }));
  const sciById = new Map(scis.map((s) => [s.id, s]));
  const volatility = changeVolatility(versions, now, { allSciIds: scis.map((s) => s.id) })
    .slice(0, 5)
    .map((v) => ({ ...v, key: sciById.get(v.sciId)!.key, name: sciById.get(v.sciId)!.name }));
  const overdue = overdueTasks(
    tasks.filter((t) => t.eco.cr.status === "IN_PROGRESS"),
    now,
  );

  return {
    totals: {
      open: crs.filter((c) => !["CLOSED", "REJECTED", "WITHDRAWN"].includes(c.status)).length,
      all: crs.length,
    },
    kpis: {
      cycleTime: averageCycleTimeDays(timings),
      decisionTime: averageDecisionTimeDays(timings),
      approvalRate: approvalRate(countOutcomes(decisions)),
      outcomes: countOutcomes(decisions),
    },
    stages: STAGES.map((s) => ({ id: s.id, label: s.label, count: crs.filter((c) => (s.statuses as readonly string[]).includes(c.status)).length })),
    byStatus: Object.fromEntries(STAGES.flatMap((s) => s.statuses).map((st) => [st, crs.filter((c) => c.status === st).length])) as Record<CrStatus, number>,
    byType: crsByType(crs, CHANGE_TYPES),
    byPriority: crsByPriority(crs, PRIORITIES),
    weekly: openedVsClosedPerWeek(timings, now, 8).map((w) => ({ week: w.weekStart.toISOString(), opened: w.opened, closed: w.closed })),
    volatility,
    locked: locked.map((l) => ({ id: l.id, key: l.key, name: l.name, at: l.checkedOutAt!.toISOString(), by: l.checkedOutBy! })),
    overdue: overdue.map((t) => ({ id: t.id, sciKey: t.sci.key, dueDate: t.dueDate.toISOString(), assignee: t.assignee, cr: { id: t.eco.cr.id, number: t.eco.cr.number } })),
    nextRelease: {
      since: lastBaseline,
      crs: closedSince(crs, lastBaseline?.createdAt ?? null)
        .sort((a, b) => +b.closedAt! - +a.closedAt!)
        .map((c) => ({ id: c.id, number: c.number, title: c.title, type: c.type, closedAt: c.closedAt!.toISOString() })),
    },
  };
}
export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
