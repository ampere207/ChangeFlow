import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CheckCircle2, Clock, Gavel, Inbox, Lock, Milestone, Percent, Rocket, TrendingUp } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { getDashboard, STAGES } from "@/lib/queries/dashboard";
import { getMyQueue } from "@/lib/queries/queue";
import { formatCrNumber, type CrStatus } from "@/lib/core/types";
import { round1 } from "@/lib/core/stats";
import { CHANGE_TYPE_META, PRIORITY_META } from "@/components/changes/meta";
import { CR_STATUS_META } from "@/lib/design/tokens";
import { PageHeader } from "@/components/common/page-header";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { CategoryBars, StageDonut, WeeklyLine } from "@/components/dashboard/charts";
import { TypeBadge } from "@/components/changes/priority-badge";

export const metadata: Metadata = { title: "Dashboard" };

const QUEUE_LABEL: Record<string, string> = {
  evaluate: "Evaluate",
  decide: "Decide",
  issue_eco: "Issue ECO",
  work: "ECO work",
  review: "Review",
  audit: "Audit",
  revisit: "Revisit",
};
const QUEUE_TAB: Record<string, string> = { evaluate: "evaluation", decide: "decision", issue_eco: "work", work: "work", review: "review", audit: "audit", revisit: "decision" };

export default async function DashboardPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { project, actor } = await requireProjectAccess(projectId);
  const [d, queue] = await Promise.all([getDashboard(projectId), getMyQueue(projectId, actor)]);
  const base = `/p/${projectId}`;
  const statusDetail = STAGES.flatMap((s) => s.statuses).map((st) => ({ label: CR_STATUS_META[st as CrStatus].label, count: d.byStatus[st as CrStatus] }));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title={project.name} description="Configuration status accounting — what changed, why, who approved it and where everything stands." />

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Open change requests" value={d.totals.open} icon={Inbox} hint={`${d.totals.all} in total`} />
        <KpiCard label="Avg cycle time" value={round1(d.kpis.cycleTime)} decimals={1} suffix=" d" icon={Clock} hint="submitted → closed" />
        <KpiCard label="Avg decision time" value={round1(d.kpis.decisionTime)} decimals={1} suffix=" d" icon={Gavel} hint="submitted → CCA decision" />
        <KpiCard
          label="Approval rate"
          value={d.kpis.approvalRate === null ? null : Math.round(d.kpis.approvalRate * 100)}
          suffix="%"
          icon={Percent}
          hint={`${d.kpis.outcomes.approved} approved · ${d.kpis.outcomes.rejected} rejected`}
        />
        <KpiCard label="Locked SCIs" value={d.locked.length} icon={Lock} hint="checked out right now" tone={d.locked.length ? "warning" : undefined} />
        <KpiCard label="Overdue ECO tasks" value={d.overdue.length} icon={AlarmClock} hint="past due, not checked in" tone={d.overdue.length ? "danger" : undefined} />
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <section className="cf-card" aria-label="My queue">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-h3">
            <Inbox className="size-4 text-primary-ink" aria-hidden="true" /> My queue
            <span className="rounded-full bg-primary/15 px-2 font-mono text-small text-primary-ink tabular">{queue.length}</span>
            <span className="ml-auto text-small font-normal text-muted-foreground">waiting on you, based on your roles</span>
          </h2>
          {queue.length === 0 ? (
            <p className="flex items-center gap-2 px-4 py-6 text-muted-foreground">
              <CheckCircle2 className="size-4 text-primary-ink" /> Nothing is waiting on you.
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {queue.map((q) => (
                <li key={`${q.crId}-${q.taskId ?? q.kind}`}>
                  <Link
                    href={q.taskId && q.action.startsWith("Check in") ? `${base}/changes/${q.crId}/work/${q.taskId}` : `${base}/changes/${q.crId}?tab=${QUEUE_TAB[q.kind]}`}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2/60"
                  >
                    <span className="w-20 shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-center text-[11px] text-muted-foreground">{QUEUE_LABEL[q.kind]}</span>
                    <span className="font-mono">{formatCrNumber(q.crNumber)}</span>
                    <span className="min-w-0 flex-1 truncate">{q.title}</span>
                    <span className="shrink-0 text-small text-primary-ink">{q.action} →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cf-card" aria-label="Next release">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-h3">
            <Rocket className="size-4 text-primary-ink" aria-hidden="true" /> Next release
          </h2>
          <div className="space-y-2 px-4 py-3">
            <p className="text-small text-muted-foreground">
              {d.nextRelease.since ? (
                <>
                  Closed since{" "}
                  <Link href={`${base}/baselines/${d.nextRelease.since.id}`} className="text-primary-ink underline underline-offset-2">
                    {d.nextRelease.since.name}
                  </Link>
                </>
              ) : (
                "Closed so far (no baseline yet)"
              )}{" "}
              — candidates for the next baseline&apos;s release notes.
            </p>
            {d.nextRelease.crs.length === 0 ? (
              <p className="text-muted-foreground">No change requests closed yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {d.nextRelease.crs.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <Link href={`${base}/changes/${c.id}`} className="font-mono hover:text-primary-ink">
                      {formatCrNumber(c.number)}
                    </Link>
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <TypeBadge type={c.type} />
                  </li>
                ))}
              </ul>
            )}
            <Link href={`${base}/baselines`} className="inline-flex items-center gap-1 pt-1 text-small text-primary-ink hover:underline">
              <Milestone className="size-3.5" /> Baselines
            </Link>
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <StageDonut stages={d.stages} detail={statusDetail} />
        <WeeklyLine weeks={d.weekly} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <CategoryBars title="CRs by type" data={Object.entries(d.byType).map(([k, v]) => ({ label: CHANGE_TYPE_META[k as keyof typeof CHANGE_TYPE_META].label, value: v }))} />
        <CategoryBars title="CRs by priority" data={Object.entries(d.byPriority).map(([k, v]) => ({ label: PRIORITY_META[k as keyof typeof PRIORITY_META].label, value: v }))} />
        <section className="cf-card p-4" aria-label="Change volatility">
          <h2 className="flex items-center gap-2 text-h3">
            <TrendingUp className="size-4 text-warning-ink" aria-hidden="true" /> Change volatility
          </h2>
          <p className="mb-3 text-small text-muted-foreground">Versions per SCI in the last 30 days — the top 5 are flagged unstable.</p>
          <ol className="space-y-2.5">
            {d.volatility.map((v) => {
              const max = Math.max(1, d.volatility[0]?.versions ?? 1);
              return (
                <li key={v.sciId} className="space-y-1">
                  <div className="flex items-center gap-2 text-small">
                    <Link href={`${base}/items/${v.sciId}?tab=history`} className="font-mono hover:text-primary-ink">
                      {v.key}
                    </Link>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{v.name}</span>
                    {v.unstable && <span className="rounded-full bg-warning/15 px-1.5 text-[10px] font-medium text-warning-ink">unstable</span>}
                    <span className="w-6 text-right font-mono tabular">{v.versions}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    <div className="h-full rounded-full bg-[var(--cf-bar)]" style={{ width: `${(v.versions / max) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="cf-card" aria-label="Locked SCIs">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-h3">
            <Lock className="size-4 text-warning-ink" aria-hidden="true" /> Locked right now
          </h2>
          {d.locked.length === 0 ? (
            <p className="px-4 py-4 text-muted-foreground">No configuration items are checked out.</p>
          ) : (
            <ul className="divide-y divide-border">
              {d.locked.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Link href={`${base}/items/${l.id}`} className="font-mono hover:text-primary-ink">
                    {l.key}
                  </Link>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{l.name}</span>
                  <span className="inline-flex items-center gap-1.5 text-small text-muted-foreground">
                    <UserAvatar name={l.by.name} color={l.by.avatarColor} size={16} /> {l.by.name} · <RelativeTime date={l.at} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="cf-card" aria-label="Overdue ECO tasks">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-h3">
            <AlarmClock className="size-4 text-danger-ink" aria-hidden="true" /> Overdue ECO tasks
          </h2>
          {d.overdue.length === 0 ? (
            <p className="px-4 py-4 text-muted-foreground">Nothing is overdue.</p>
          ) : (
            <ul className="divide-y divide-border">
              {d.overdue.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Link href={`${base}/changes/${t.cr.id}?tab=work`} className="font-mono hover:text-primary-ink">
                    {formatCrNumber(t.cr.number)}
                  </Link>
                  <span className="font-mono text-muted-foreground">{t.sciKey}</span>
                  <span className="ml-auto inline-flex items-center gap-1.5 text-small">
                    <UserAvatar name={t.assignee.name} color={t.assignee.avatarColor} size={16} /> {t.assignee.name} ·{" "}
                    <span className="text-danger-ink">
                      due <RelativeTime date={t.dueDate} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
