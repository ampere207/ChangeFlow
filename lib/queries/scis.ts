import "server-only";
import { prisma } from "@/lib/db";
import type { SciStatus, SciType } from "@/lib/core/types";

export interface SciRow {
  id: string;
  key: string;
  name: string;
  type: SciType;
  status: SciStatus;
  description: string;
  tags: string[];
  version: string | null;
  versionCount: number;
  lastChangedAt: string;
  owner: { id: string; name: string; avatarColor: string };
  checkedOutBy: { name: string; at: string } | null;
}

export async function listScis(projectId: string): Promise<SciRow[]> {
  const [scis, latest] = await Promise.all([
    prisma.sci.findMany({
      where: { projectId },
      include: {
        owner: { select: { id: true, name: true, avatarColor: true } },
        checkedOutBy: { select: { name: true } },
        currentVersion: { select: { version: true } },
        _count: { select: { versions: true } },
      },
      orderBy: { key: "asc" },
    }),
    prisma.sciVersion.groupBy({ by: ["sciId"], where: { sci: { projectId } }, _max: { createdAt: true } }),
  ]);
  const last = new Map(latest.map((l) => [l.sciId, l._max.createdAt]));
  return scis.map((s) => ({
    id: s.id,
    key: s.key,
    name: s.name,
    type: s.type,
    status: s.status,
    description: s.description,
    tags: s.tags,
    version: s.currentVersion?.version ?? null,
    versionCount: s._count.versions,
    lastChangedAt: (last.get(s.id) ?? s.updatedAt).toISOString(),
    owner: s.owner,
    checkedOutBy: s.checkedOutBy && s.checkedOutAt ? { name: s.checkedOutBy.name, at: s.checkedOutAt.toISOString() } : null,
  }));
}

export async function getSciDetail(projectId: string, sciId: string) {
  return prisma.sci.findFirst({
    where: { id: sciId, projectId },
    include: {
      owner: { select: { id: true, name: true, avatarColor: true } },
      checkedOutBy: { select: { id: true, name: true } },
      currentVersion: true,
      versions: {
        include: { author: { select: { id: true, name: true, avatarColor: true } }, cr: { select: { id: true, number: true, title: true } } },
        orderBy: [{ createdAt: "desc" }],
      },
      dependsOn: { include: { to: { select: { id: true, key: true, name: true, type: true, status: true } } }, orderBy: { createdAt: "asc" } },
      dependents: { include: { from: { select: { id: true, key: true, name: true, type: true, status: true } } }, orderBy: { createdAt: "asc" } },
      attachments: { include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
      baselineItems: { include: { baseline: { select: { id: true, name: true, createdAt: true } } } },
    },
  });
}
export type SciDetail = NonNullable<Awaited<ReturnType<typeof getSciDetail>>>;

/** All SCIs and dependency edges of a project, edges in insertion order (deterministic impact paths). */
export async function getGraph(projectId: string) {
  const [scis, deps] = await Promise.all([
    prisma.sci.findMany({
      where: { projectId },
      select: { id: true, key: true, name: true, type: true, status: true, currentVersion: { select: { version: true } } },
      orderBy: { key: "asc" },
    }),
    prisma.dependency.findMany({
      where: { from: { projectId } },
      select: { id: true, fromSciId: true, toSciId: true, type: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  return {
    nodes: scis.map((s) => ({ id: s.id, key: s.key, name: s.name, type: s.type, status: s.status, version: s.currentVersion?.version ?? null })),
    edges: deps.map((d) => ({ id: d.id, from: d.fromSciId, to: d.toSciId, type: d.type })),
  };
}
export type GraphData = Awaited<ReturnType<typeof getGraph>>;
