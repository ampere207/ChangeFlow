import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText, Milestone, Minus, Plus, RefreshCw } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/session";
import { compareBaselineItems } from "@/lib/core/baselines";
import { closedCrsBetween, crsBehindChanges, getBaseline, listBaselines } from "@/lib/queries/baselines";
import { formatCrNumber } from "@/lib/core/types";
import { KeyText } from "@/components/common/key-text";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { BaselineComparePicker } from "@/components/baselines/baseline-compare-picker";
import { ReleaseNotesPanel, type SavedNotes } from "@/components/ai/release-notes-panel";
import { can } from "@/lib/core/permissions";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Params = { projectId: string; id: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { projectId, id } = await params;
  const b = await prisma.baseline.findFirst({ where: { id, projectId }, select: { name: true } });
  return { title: b?.name ?? "Baseline" };
}

export default async function BaselinePage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ compare?: string }> }) {
  const { projectId, id } = await params;
  const { compare } = await searchParams;
  const { actor } = await requireProjectAccess(projectId);
  const [baseline, all] = await Promise.all([getBaseline(projectId, id), listBaselines(projectId)]);
  if (!baseline) notFound();

  const chronological = [...all].sort((a, b) => +a.createdAt - +b.createdAt);
  const idx = chronological.findIndex((b) => b.id === baseline.id);
  const previous = idx > 0 ? chronological[idx - 1]! : null;
  const otherId = compare ?? previous?.id;
  const other = otherId && otherId !== baseline.id ? await getBaseline(projectId, otherId) : null;

  // Compare older → newer regardless of which one the user picked.
  let comparison = null;
  if (other) {
    const [older, newer] = other.createdAt < baseline.createdAt ? [other, baseline] : [baseline, other];
    const entries = (b: typeof baseline) => b.items.map((i) => ({ sciId: i.sciId, version: i.version.version }));
    const result = compareBaselineItems(entries(older), entries(newer));
    const sciInfo = new Map([...older.items, ...newer.items].map((i) => [i.sciId, i.sci]));
    const causes = await crsBehindChanges(
      result.changed.map((c) => c.sciId),
      older.createdAt,
      newer.createdAt,
    );
    comparison = { older, newer, result, sciInfo, causes };
  }
  const releaseCrs = await closedCrsBetween(projectId, previous?.createdAt ?? null, baseline.createdAt);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-2">
        <p className="flex items-center gap-2 text-muted-foreground">
          <Milestone className="size-4 text-primary-ink" aria-hidden="true" />
          <Link href={`/p/${projectId}/baselines`} className="hover:text-foreground">
            Baselines
          </Link>
        </p>
        <h1 className="text-h1">{baseline.name}</h1>
        {baseline.description && <p className="text-muted-foreground">{baseline.description}</p>}
        <p className="flex items-center gap-2 text-small text-muted-foreground">
          <UserAvatar name={baseline.createdBy.name} color={baseline.createdBy.avatarColor} size={18} /> Created by {baseline.createdBy.name} ·{" "}
          <RelativeTime date={baseline.createdAt} /> · <span className="tabular">{baseline.items.length} SCIs</span> · immutable
        </p>
      </header>

      <section className="cf-card overflow-hidden" aria-label="Contents">
        <h2 className="border-b border-border px-4 py-2.5 text-h3">Contents</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Item</TableHead>
              <TableHead>Version</TableHead>
              <TableHead className="pr-4">Version saved</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {baseline.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="pl-4">
                  <Link href={`/p/${projectId}/items/${i.sci.id}?v=${i.version.id}`} className="flex items-center gap-2.5 hover:text-primary-ink">
                    <SciTypeIcon type={i.sci.type} />
                    <KeyText>{i.sci.key}</KeyText>
                    <span className="text-muted-foreground">{i.sci.name}</span>
                  </Link>
                </TableCell>
                <TableCell>
                  <KeyText>v{i.version.version}</KeyText>
                </TableCell>
                <TableCell className="pr-4 text-muted-foreground">
                  <RelativeTime date={i.version.createdAt} /> — {i.version.changeSummary}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="cf-card space-y-4 p-4" aria-label="Compare baselines">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-h3">Compare with</h2>
          <BaselineComparePicker
            base={`/p/${projectId}/baselines/${baseline.id}`}
            value={other?.id ?? ""}
            options={all.filter((b) => b.id !== baseline.id).map((b) => ({ id: b.id, name: b.name }))}
          />
        </div>
        {!comparison ? (
          <p className="text-muted-foreground">This is the first baseline — there is nothing earlier to compare with.</p>
        ) : (
          <>
            <p className="font-mono text-small text-muted-foreground">
              {comparison.older.name} <ArrowRight className="inline size-3" /> {comparison.newer.name}
            </p>
            <div className="grid gap-4 md:grid-cols-3">
              <CompareList title="Added" icon={Plus} tone="text-primary-ink" empty="No SCIs added.">
                {comparison.result.added.map((e) => {
                  const s = comparison.sciInfo.get(e.sciId)!;
                  return (
                    <li key={e.sciId}>
                      <KeyText>{s.key}</KeyText> <span className="text-muted-foreground">{s.name}</span> <KeyText className="text-primary-ink">v{e.version}</KeyText>
                    </li>
                  );
                })}
              </CompareList>
              <CompareList title="Changed" icon={RefreshCw} tone="text-warning-ink" empty="No SCIs changed.">
                {comparison.result.changed.map((c) => {
                  const s = comparison.sciInfo.get(c.sciId)!;
                  const crs = comparison.causes.get(c.sciId) ?? [];
                  return (
                    <li key={c.sciId}>
                      <KeyText>{s.key}</KeyText>{" "}
                      <KeyText className="text-muted-foreground">
                        v{c.from} → <span className="text-warning-ink">v{c.to}</span>
                      </KeyText>
                      <span className="block text-small text-muted-foreground">
                        {crs.length
                          ? crs.map((cr) => (
                              <Link key={cr.id} href={`/p/${projectId}/changes/${cr.id}`} className="mr-2 font-mono text-primary-ink hover:underline">
                                {formatCrNumber(cr.number)}
                              </Link>
                            ))
                          : "No change request recorded"}
                      </span>
                    </li>
                  );
                })}
              </CompareList>
              <CompareList title="Removed" icon={Minus} tone="text-danger-ink" empty="No SCIs removed.">
                {comparison.result.removed.map((e) => {
                  const s = comparison.sciInfo.get(e.sciId)!;
                  return (
                    <li key={e.sciId}>
                      <KeyText>{s.key}</KeyText> <span className="text-muted-foreground">{s.name}</span>
                    </li>
                  );
                })}
              </CompareList>
            </div>
            <p className="text-small text-muted-foreground tabular">{comparison.result.unchanged.length} SCI(s) unchanged.</p>
          </>
        )}
      </section>

      <section className="cf-card space-y-3 p-4" aria-label="Release notes">
        <h2 className="flex items-center gap-2 text-h3">
          <FileText className="size-4 text-muted-foreground" aria-hidden="true" /> Release notes
        </h2>
        <p className="text-small text-muted-foreground">
          Change requests closed {previous ? `since “${previous.name}”` : "before this baseline"} — the source for the release notes below.
        </p>
        {releaseCrs.length === 0 ? (
          <p className="text-muted-foreground">No change requests were closed in this period.</p>
        ) : (
          <ul className="space-y-1">
            {releaseCrs.map((cr) => (
              <li key={cr.id}>
                <Link href={`/p/${projectId}/changes/${cr.id}`} className="font-mono text-primary-ink hover:underline">
                  {formatCrNumber(cr.number)}
                </Link>{" "}
                {cr.title} <span className="text-small text-muted-foreground">({cr.type.toLowerCase()})</span>
              </li>
            ))}
          </ul>
        )}
        <ReleaseNotesPanel
          projectId={projectId}
          baselineId={baseline.id}
          baselineName={baseline.name}
          canEdit={can(actor, "baseline.create", {}).allowed}
          hasCandidates={releaseCrs.length > 0}
          saved={(baseline.releaseNotes as SavedNotes | null) ?? null}
        />
      </section>
    </div>
  );
}

function CompareList({
  title,
  icon: Icon,
  tone,
  empty,
  children,
}: {
  title: string;
  icon: typeof Plus;
  tone: string;
  empty: string;
  children: React.ReactNode[];
}) {
  return (
    <div className="rounded-lg border border-border p-3">
      <h3 className={`mb-2 flex items-center gap-1.5 font-medium ${tone}`}>
        <Icon className="size-4" aria-hidden="true" /> {title} <span className="font-mono text-small tabular">{children.length}</span>
      </h3>
      {children.length ? <ul className="space-y-1.5">{children}</ul> : <p className="text-small text-muted-foreground">{empty}</p>}
    </div>
  );
}
