import "server-only";
import { prisma } from "@/lib/db";
import { approvalRate, averageCycleTimeDays, countOutcomes } from "@/lib/core/stats";

/** Configuration status report for a date range (spec §5.7). */
export async function getStatusReport(projectId: string, from: Date, to: Date) {
  const range = { gte: from, lte: to };
  const [opened, closed, decisions, versions, baselines, audits, statusNow, locks, overdue] = await Promise.all([
    prisma.changeRequest.findMany({
      where: { projectId, createdAt: range },
      select: { id: true, number: true, title: true, type: true, priority: true, status: true, createdAt: true, requester: { select: { name: true } } },
      orderBy: { number: "asc" },
    }),
    prisma.changeRequest.findMany({ where: { projectId, closedAt: range }, select: { id: true, number: true, title: true, type: true, createdAt: true, closedAt: true }, orderBy: { closedAt: "asc" } }),
    prisma.decision.findMany({
      where: { cr: { projectId }, createdAt: range },
      select: { crId: true, decision: true, comment: true, createdAt: true, decider: { select: { name: true } }, cr: { select: { number: true, title: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.sciVersion.findMany({
      where: { sci: { projectId }, createdAt: range },
      select: { id: true, version: true, branch: true, changeSummary: true, createdAt: true, sci: { select: { key: true } }, author: { select: { name: true } }, cr: { select: { number: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.baseline.findMany({ where: { projectId, createdAt: range }, select: { id: true, name: true, createdAt: true, createdBy: { select: { name: true } }, _count: { select: { items: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.audit.findMany({
      where: { createdAt: range, OR: [{ cr: { projectId } }, { baseline: { projectId } }] },
      select: { id: true, result: true, findings: true, createdAt: true, auditor: { select: { name: true } }, cr: { select: { number: true } }, baseline: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.changeRequest.groupBy({ by: ["status"], where: { projectId }, _count: true }),
    prisma.sci.findMany({ where: { projectId, checkedOutById: { not: null } }, select: { key: true, checkedOutAt: true, checkedOutBy: { select: { name: true } } } }),
    prisma.ecoTask.findMany({
      where: { eco: { cr: { projectId, status: "IN_PROGRESS" } }, status: { not: "CHECKED_IN" }, dueDate: { lt: to } },
      select: { dueDate: true, sci: { select: { key: true } }, assignee: { select: { name: true } }, eco: { select: { cr: { select: { number: true } } } } },
    }),
  ]);
  const outcomes = countOutcomes(decisions.map((d) => ({ crId: d.crId, decision: d.decision, createdAt: d.createdAt })));
  return {
    opened,
    closed,
    decisions,
    versions,
    baselines,
    audits,
    statusNow: statusNow.map((s) => ({ status: s.status, count: s._count })),
    locks,
    overdue,
    summary: {
      opened: opened.length,
      closed: closed.length,
      cycleTime: averageCycleTimeDays(closed),
      approvalRate: approvalRate(outcomes),
      outcomes,
      versions: versions.length,
      baselines: baselines.length,
      auditsPassed: audits.filter((a) => a.result === "PASS").length,
      auditsFailed: audits.filter((a) => a.result === "FAIL").length,
    },
  };
}
