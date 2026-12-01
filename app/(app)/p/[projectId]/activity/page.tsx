import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { ACTIVITY_CATEGORIES, activityHref, listActivity, parseActivityFilter } from "@/lib/queries/activity";
import { projectMembers } from "@/lib/queries/changes";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { ActivityFilters } from "@/components/activity/activity-filters";
import { eventIcon } from "@/components/activity/event-icon";

export const metadata: Metadata = { title: "Activity" };

const dayLabel = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { projectId } = await params;
  const sp = await searchParams;
  await requireProjectAccess(projectId);
  const filter = parseActivityFilter(sp);
  const limit = Math.min(Number(sp.limit) || 100, 1000);
  const [{ events, total }, members] = await Promise.all([listActivity(projectId, filter, limit), projectMembers(projectId)]);
  const base = `/p/${projectId}/activity`;

  const groups: { day: string; items: typeof events }[] = [];
  for (const e of events) {
    const day = dayLabel(e.createdAt);
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1)!.items.push(e);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Activity"
        description="The configuration status report: every event — what happened, who did it, when, and what it touched."
      />
      <ActivityFilters
        base={base}
        categories={Object.entries(ACTIVITY_CATEGORIES).map(([id, c]) => ({ id, label: c.label }))}
        members={members.map((m) => ({ id: m.id, name: m.name }))}
      />
      <p className="text-small text-muted-foreground" aria-live="polite">
        Showing {events.length} of {total} event{total === 1 ? "" : "s"}
      </p>
      {events.length === 0 ? (
        <EmptyState icon={History} title="No events match these filters." />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.day} aria-label={g.day}>
              <h2 className="sticky top-14 z-10 -mx-1 mb-2 bg-background/90 px-1 py-1 text-small font-medium text-muted-foreground backdrop-blur">{g.day}</h2>
              <ol className="cf-card divide-y divide-border">
                {g.items.map((e) => {
                  const Icon = eventIcon(e.type);
                  const href = activityHref(projectId, e);
                  const meta = (e.meta ?? {}) as Record<string, unknown>;
                  const touched = [meta.key, ...(Array.isArray(meta.keys) ? meta.keys : []), meta.from && meta.to && typeof meta.from === "string" && /^\d/.test(meta.from) ? `v${meta.from} → v${meta.to}` : null].filter(Boolean) as string[];
                  return (
                    <li key={e.id} className="flex gap-3 px-4 py-2.5">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2">
                        <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p>{href ? <Link href={href} className="hover:text-primary-ink">{e.summary}</Link> : e.summary}</p>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-small text-muted-foreground">
                          <UserAvatar name={e.actor.name} color={e.actor.avatarColor} size={14} /> {e.actor.name} · <RelativeTime date={e.createdAt} />
                          <span className="font-mono text-[10px]">{e.type}</span>
                          {touched.length > 0 && <span className="font-mono text-[11px]">· {touched.slice(0, 12).join(", ")}</span>}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {events.length < total && (
            <Link href={`${base}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), limit: String(limit + 100) } as Record<string, string>).toString()}`} scroll={false} className="block text-center text-primary-ink hover:underline">
              Show more
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
