import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

/** A category matches by entity type, plus specific event types recorded on another entity (a CR audit is a CR event). */
export const ACTIVITY_CATEGORIES = {
  changes: { label: "Change requests", entityTypes: ["CR", "REVIEW", "COMMENT", "ECO"], types: [] },
  items: { label: "Items & versions", entityTypes: ["SCI", "VERSION", "DEPENDENCY"], types: [] },
  baselines: { label: "Baselines", entityTypes: ["BASELINE"], types: [] },
  audits: { label: "Audits", entityTypes: ["AUDIT"], types: ["cr.closed", "cr.audit_failed"] },
  project: { label: "Project & members", entityTypes: ["PROJECT", "MEMBER"], types: [] },
} as const satisfies Record<string, { label: string; entityTypes: readonly string[]; types: readonly string[] }>;
export type ActivityCategory = keyof typeof ACTIVITY_CATEGORIES;

export interface ActivityFilter {
  category?: ActivityCategory;
  actorId?: string;
  from?: Date;
  to?: Date;
  q?: string;
}

export function activityWhere(projectId: string, f: ActivityFilter): Prisma.ActivityEventWhereInput {
  return {
    projectId,
    ...(f.category
      ? {
          OR: [
            { entityType: { in: [...ACTIVITY_CATEGORIES[f.category].entityTypes] } },
            ...(ACTIVITY_CATEGORIES[f.category].types.length ? [{ type: { in: [...ACTIVITY_CATEGORIES[f.category].types] as string[] } }] : []),
          ],
        }
      : {}),
    ...(f.actorId ? { actorId: f.actorId } : {}),
    ...(f.from || f.to ? { createdAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
    ...(f.q ? { summary: { contains: f.q, mode: "insensitive" as const } } : {}),
  };
}

export async function listActivity(projectId: string, f: ActivityFilter, limit = 100) {
  const where = activityWhere(projectId, f);
  const [events, total] = await Promise.all([
    prisma.activityEvent.findMany({ where, include: { actor: { select: { id: true, name: true, avatarColor: true } } }, orderBy: { createdAt: "desc" }, take: limit }),
    prisma.activityEvent.count({ where }),
  ]);
  return { events, total };
}

/** Where an event links to in the app. */
export function activityHref(projectId: string, e: { entityType: string; entityId: string; meta: unknown }): string | null {
  const m = (e.meta ?? {}) as { crId?: string; sciId?: string; baselineId?: string };
  const p = `/p/${projectId}`;
  switch (e.entityType) {
    case "CR":
    case "REVIEW":
      return `${p}/changes/${e.entityId}`;
    case "COMMENT":
      return m.crId ? `${p}/changes/${m.crId}` : null;
    case "SCI":
      return `${p}/items/${e.entityId}`;
    case "VERSION":
      return m.crId ? `${p}/changes/${m.crId}` : m.sciId ? `${p}/items/${m.sciId}?tab=history` : null;
    case "BASELINE":
      return `${p}/baselines/${e.entityId}`;
    case "AUDIT":
      return m.baselineId ? `${p}/baselines/${m.baselineId}` : m.crId ? `${p}/changes/${m.crId}?tab=audit` : `${p}/audits`;
    case "MEMBER":
      return `${p}/settings`;
    default:
      return null;
  }
}

/** Parse ?category=&actor=&from=&to=&q= */
export function parseActivityFilter(sp: Record<string, string | undefined>): ActivityFilter {
  const date = (s?: string, end = false) => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
    const d = new Date(`${s}T${end ? "23:59:59.999" : "00:00:00"}`);
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  return {
    category: sp.category && sp.category in ACTIVITY_CATEGORIES ? (sp.category as ActivityCategory) : undefined,
    actorId: sp.actor || undefined,
    from: date(sp.from),
    to: date(sp.to, true),
    q: sp.q?.trim().slice(0, 100) || undefined,
  };
}
