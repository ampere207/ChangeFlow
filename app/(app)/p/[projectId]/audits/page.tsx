import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, ShieldCheck, ShieldX } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { formatCrNumber } from "@/lib/core/types";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { CrStatusChip } from "@/components/common/status-chip";
import { BaselineAuditButton } from "@/components/audits/baseline-audit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Audits" };

export default async function AuditsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  const [audits, awaiting, baselines] = await Promise.all([
    prisma.audit.findMany({
      where: { OR: [{ cr: { projectId } }, { baseline: { projectId } }] },
      include: {
        auditor: { select: { name: true, avatarColor: true } },
        cr: { select: { id: true, number: true, title: true } },
        baseline: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.changeRequest.findMany({ where: { projectId, status: "AUDIT" }, select: { id: true, number: true, title: true, status: true, updatedAt: true }, orderBy: { updatedAt: "asc" } }),
    prisma.baseline.findMany({ where: { projectId }, select: { id: true, name: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const mayAuditBaseline = can(actor, "baseline.audit", {}).allowed;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Configuration audits" description="Did each change do what its ECO said, follow the process and update everything it affected?" />

      <section className="cf-card" aria-label="Waiting for audit">
        <h2 className="border-b border-border px-5 py-3 text-h3">Waiting for audit</h2>
        {awaiting.length === 0 ? (
          <p className="px-5 py-4 text-muted-foreground">No change requests are waiting for an audit.</p>
        ) : (
          <ul className="divide-y divide-border">
            {awaiting.map((cr) => (
              <li key={cr.id} className="flex items-center gap-3 px-5 py-3">
                <Link href={`/p/${projectId}/changes/${cr.id}?tab=audit`} className="font-mono hover:text-primary-ink">
                  {formatCrNumber(cr.number)}
                </Link>
                <span className="flex-1 truncate">{cr.title}</span>
                <CrStatusChip status={cr.status} />
                <span className="text-small text-muted-foreground">
                  since <RelativeTime date={cr.updatedAt} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="cf-card" aria-label="Baseline audits">
        <h2 className="border-b border-border px-5 py-3 text-h3">Baseline audits</h2>
        <p className="px-5 pt-3 text-small text-muted-foreground">Checks that every item in a baseline is reviewed and has no open change request.</p>
        <ul className="divide-y divide-border">
          {baselines.map((b) => (
            <li key={b.id} className="flex items-center gap-3 px-5 py-3">
              <Link href={`/p/${projectId}/baselines/${b.id}`} className="flex-1 hover:text-primary-ink">
                {b.name}
              </Link>
              {mayAuditBaseline && <BaselineAuditButton projectId={projectId} baselineId={b.id} name={b.name} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="cf-card overflow-hidden" aria-label="Audit history">
        <h2 className="border-b border-border px-5 py-3 text-h3">History</h2>
        {audits.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No audits yet." className="border-0" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Result</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Findings</TableHead>
                <TableHead>Auditor</TableHead>
                <TableHead className="pr-5">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audits.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="pl-5">
                    {a.result === "PASS" ? (
                      <span className="inline-flex items-center gap-1.5 text-primary-ink">
                        <ShieldCheck className="size-4" /> Pass
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-danger-ink">
                        <ShieldX className="size-4" /> Fail
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {a.cr ? (
                      <Link href={`/p/${projectId}/changes/${a.cr.id}?tab=audit`} className="hover:text-primary-ink">
                        <span className="font-mono">{formatCrNumber(a.cr.number)}</span> <span className="text-muted-foreground">{a.cr.title}</span>
                      </Link>
                    ) : a.baseline ? (
                      <Link href={`/p/${projectId}/baselines/${a.baseline.id}`} className="hover:text-primary-ink">
                        Baseline “{a.baseline.name}”
                      </Link>
                    ) : null}
                  </TableCell>
                  <TableCell className="max-w-80 truncate text-muted-foreground">{a.findings ?? "—"}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <UserAvatar name={a.auditor.name} color={a.auditor.avatarColor} size={18} /> {a.auditor.name}
                    </span>
                  </TableCell>
                  <TableCell className="pr-5 text-muted-foreground">
                    <RelativeTime date={a.createdAt} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
