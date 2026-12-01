import type { Metadata } from "next";
import { requireProjectAccess } from "@/lib/session";
import { getStatusReport } from "@/lib/queries/report";
import { formatCrNumber, type CrStatus } from "@/lib/core/types";
import { daysBetween, round1 } from "@/lib/core/stats";
import { CR_STATUS_META } from "@/lib/design/tokens";
import { CHANGE_TYPE_META, PRIORITY_META } from "@/components/changes/meta";
import { PrintButton } from "@/components/reports/print-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata: Metadata = { title: "Status report" };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const fmtTime = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function parseDate(s: string | undefined, fallback: Date, end = false) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return fallback;
  const d = new Date(`${s}T${end ? "23:59:59.999" : "00:00:00"}`);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="cf-card space-y-2 p-4">
      <h2 className="text-h3">
        {title} {count !== undefined && <span className="font-mono text-small text-muted-foreground">({count})</span>}
      </h2>
      {children}
    </section>
  );
}

function T({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <p className="text-small text-muted-foreground">{empty}</p>;
  return (
    <table className="w-full text-small">
      <thead>
        <tr className="text-left text-muted-foreground">
          {head.map((h) => (
            <th key={h} className="pr-3 pb-1 font-medium">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-border align-top">
            {r.map((c, j) => (
              <td key={j} className="py-1 pr-3">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function ReportPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { projectId } = await params;
  const sp = await searchParams;
  const { project, user } = await requireProjectAccess(projectId);
  const now = new Date();
  const from = parseDate(sp.from, new Date(now.getTime() - 30 * 86_400_000));
  const to = parseDate(sp.to, now, true);
  const r = await getStatusReport(projectId, from, to);
  const mono = (s: string) => <span className="font-mono">{s}</span>;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <form className="no-print cf-card flex flex-wrap items-end gap-3 p-4" method="get">
        <div className="space-y-1">
          <Label htmlFor="r-from">From</Label>
          <Input id="r-from" type="date" name="from" defaultValue={iso(from)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="r-to">To</Label>
          <Input id="r-to" type="date" name="to" defaultValue={iso(to)} />
        </div>
        <Button type="submit" variant="outline">
          Update report
        </Button>
        <div className="ml-auto">
          <PrintButton />
        </div>
      </form>

      <header className="space-y-1">
        <p className="text-small text-muted-foreground">Configuration status report</p>
        <h1 className="text-h1">{project.name}</h1>
        <p className="text-muted-foreground">
          {fmt(from)} – {fmt(to)} · generated {fmtTime(now)} by {user.name}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Summary">
        {[
          ["CRs opened", String(r.summary.opened)],
          ["CRs closed", String(r.summary.closed)],
          ["Avg cycle time (closed)", r.summary.cycleTime === null ? "—" : `${round1(r.summary.cycleTime)} d`],
          ["Approval rate", r.summary.approvalRate === null ? "—" : `${Math.round(r.summary.approvalRate * 100)}%`],
          ["New versions", String(r.summary.versions)],
          ["Baselines created", String(r.summary.baselines)],
          ["Audits passed / failed", `${r.summary.auditsPassed} / ${r.summary.auditsFailed}`],
          ["Locked SCIs now", String(r.locks.length)],
        ].map(([label, value]) => (
          <div key={label} className="cf-card p-3">
            <div className="text-small text-muted-foreground">{label}</div>
            <div className="font-heading text-h2 font-bold tabular">{value}</div>
          </div>
        ))}
      </section>

      <Section title="Change requests by status (now)">
        <T
          head={["Status", "CRs"]}
          rows={r.statusNow.sort((a, b) => b.count - a.count).map((s) => [CR_STATUS_META[s.status as CrStatus].label, <span key="c" className="font-mono tabular">{s.count}</span>])}
          empty="No change requests."
        />
      </Section>

      <Section title="Change requests opened" count={r.opened.length}>
        <T
          head={["CR", "Title", "Type", "Priority", "Requester", "Status"]}
          rows={r.opened.map((c) => [mono(formatCrNumber(c.number)), c.title, CHANGE_TYPE_META[c.type].label, PRIORITY_META[c.priority].label, c.requester.name, CR_STATUS_META[c.status].label])}
          empty="No change requests were opened in this period."
        />
      </Section>

      <Section title="Change requests closed" count={r.closed.length}>
        <T
          head={["CR", "Title", "Type", "Closed", "Cycle time"]}
          rows={r.closed.map((c) => [mono(formatCrNumber(c.number)), c.title, CHANGE_TYPE_META[c.type].label, fmt(c.closedAt!), `${round1(daysBetween(c.createdAt, c.closedAt!))} d`])}
          empty="No change requests were closed in this period."
        />
      </Section>

      <Section title="CCA decisions" count={r.decisions.length}>
        <T
          head={["When", "CR", "Decision", "By", "Comment"]}
          rows={r.decisions.map((d) => [fmt(d.createdAt), mono(formatCrNumber(d.cr.number)), d.decision.toLowerCase(), d.decider.name, d.comment || "—"])}
          empty="No decisions in this period."
        />
      </Section>

      <Section title="New versions" count={r.versions.length}>
        <T
          head={["When", "SCI", "Version", "Author", "CR", "Summary"]}
          rows={r.versions.map((v) => [fmt(v.createdAt), mono(v.sci.key), mono(`v${v.version}${v.branch ? ` (${v.branch})` : ""}`), v.author.name, v.cr ? mono(formatCrNumber(v.cr.number)) : "—", v.changeSummary])}
          empty="No versions were created in this period."
        />
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Baselines" count={r.baselines.length}>
          <T head={["When", "Name", "SCIs", "By"]} rows={r.baselines.map((b) => [fmt(b.createdAt), b.name, String(b._count.items), b.createdBy.name])} empty="No baselines in this period." />
        </Section>
        <Section title="Audits" count={r.audits.length}>
          <T
            head={["When", "Subject", "Result", "Auditor"]}
            rows={r.audits.map((a) => [fmt(a.createdAt), a.cr ? mono(formatCrNumber(a.cr.number)) : `Baseline “${a.baseline?.name}”`, a.result === "PASS" ? "Pass" : "Fail", a.auditor.name])}
            empty="No audits in this period."
          />
        </Section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Locked SCIs (now)" count={r.locks.length}>
          <T head={["SCI", "Held by", "Since"]} rows={r.locks.map((l) => [mono(l.key), l.checkedOutBy?.name ?? "—", fmtTime(l.checkedOutAt!)])} empty="Nothing is checked out." />
        </Section>
        <Section title="Overdue ECO tasks" count={r.overdue.length}>
          <T head={["CR", "SCI", "Assignee", "Due"]} rows={r.overdue.map((t) => [mono(formatCrNumber(t.eco.cr.number)), mono(t.sci.key), t.assignee.name, fmt(t.dueDate)])} empty="Nothing is overdue." />
        </Section>
      </div>
    </div>
  );
}
