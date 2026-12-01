import type { Metadata } from "next";
import Link from "next/link";
import { Milestone } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { isBaselineEligible } from "@/lib/core/audit";
import { listBaselines } from "@/lib/queries/baselines";
import { listScis } from "@/lib/queries/scis";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { CreateBaselineDialog } from "@/components/baselines/create-baseline-dialog";

export const metadata: Metadata = { title: "Baselines" };

export default async function BaselinesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  const [baselines, scis] = await Promise.all([listBaselines(projectId), listScis(projectId)]);
  const mayCreate = can(actor, "baseline.create", {}).allowed;
  const createDialog = mayCreate && (
    <CreateBaselineDialog
      projectId={projectId}
      scis={scis.map((s) => ({ id: s.id, key: s.key, name: s.name, type: s.type, status: s.status, version: s.version, eligible: isBaselineEligible(s.status) && !!s.version }))}
    />
  );

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Baselines"
        description="Named, immutable snapshots of configuration items. Once baselined, an item changes only through an approved change request."
        actions={createDialog}
      />
      {baselines.length === 0 ? (
        <EmptyState icon={Milestone} title="No baselines yet. Freeze reviewed items into your first baseline." action={createDialog} />
      ) : (
        <ol className="relative space-y-4 border-l-2 border-border pl-6" aria-label="Baseline timeline">
          {baselines.map((b, i) => (
            <li key={b.id} className="relative">
              <span
                className="absolute top-5 -left-[33px] flex size-4 items-center justify-center rounded-full border-2 border-primary bg-background"
                aria-hidden="true"
              >
                {i === 0 && <span className="size-1.5 rounded-full bg-primary" />}
              </span>
              <Link href={`/p/${projectId}/baselines/${b.id}`} className="cf-card block p-4 transition-colors hover:border-primary/50">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Milestone className="size-4 text-primary-ink" aria-hidden="true" />
                  <h2 className="text-h3">{b.name}</h2>
                  {i === 0 && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] text-primary-ink">latest</span>}
                  <span className="ml-auto font-mono text-small text-muted-foreground tabular">{b._count.items} SCIs</span>
                </div>
                {b.description && <p className="mt-1 text-muted-foreground">{b.description}</p>}
                <p className="mt-2 flex items-center gap-2 text-small text-muted-foreground">
                  <UserAvatar name={b.createdBy.name} color={b.createdBy.avatarColor} size={16} /> {b.createdBy.name} ·{" "}
                  <RelativeTime date={b.createdAt} />
                </p>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
