import "server-only";
import { prisma } from "@/lib/db";

export async function listBaselines(projectId: string) {
  return prisma.baseline.findMany({
    where: { projectId },
    include: { createdBy: { select: { name: true, avatarColor: true } }, _count: { select: { items: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function getBaseline(projectId: string, id: string) {
  return prisma.baseline.findFirst({
    where: { id, projectId },
    include: {
      createdBy: { select: { name: true, avatarColor: true } },
      items: {
        include: {
          sci: { select: { id: true, key: true, name: true, type: true, status: true } },
          version: { select: { id: true, version: true, createdAt: true, changeSummary: true } },
        },
        orderBy: { sci: { key: "asc" } },
      },
    },
  });
}
export type BaselineDetail = NonNullable<Awaited<ReturnType<typeof getBaseline>>>;

/** CRs whose versions moved each SCI between two baselines (for "which CRs caused each change"). */
export async function crsBehindChanges(sciIds: string[], after: Date, upTo: Date) {
  if (sciIds.length === 0) return new Map<string, { id: string; number: number; title: string }[]>();
  const versions = await prisma.sciVersion.findMany({
    where: { sciId: { in: sciIds }, crId: { not: null }, createdAt: { gt: after, lte: upTo } },
    select: { sciId: true, cr: { select: { id: true, number: true, title: true } } },
  });
  const out = new Map<string, { id: string; number: number; title: string }[]>();
  for (const v of versions) {
    if (!v.cr) continue;
    const list = out.get(v.sciId) ?? [];
    if (!list.some((c) => c.id === v.cr!.id)) list.push(v.cr);
    out.set(v.sciId, list);
  }
  return out;
}

/** Closed CRs between the previous baseline and this one — the release-notes candidate list. */
export async function closedCrsBetween(projectId: string, after: Date | null, upTo: Date) {
  return prisma.changeRequest.findMany({
    where: { projectId, status: "CLOSED", closedAt: { ...(after ? { gt: after } : {}), lte: upTo } },
    select: { id: true, number: true, title: true, type: true, closedAt: true },
    orderBy: { closedAt: "asc" },
  });
}
