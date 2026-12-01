import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock, Milestone } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { analyzeImpact } from "@/lib/core/impact";
import { compareVersions, versionLabel } from "@/lib/core/versioning";
import { getGraph, getSciDetail } from "@/lib/queries/scis";
import { buildDiffView } from "@/lib/diff/build";
import { highlightToHtml, languageFor } from "@/lib/highlight";
import { KeyText } from "@/components/common/key-text";
import { RelativeTime } from "@/components/common/relative-time";
import { SciStatusChip } from "@/components/common/status-chip";
import { UserAvatar } from "@/components/common/user-avatar";
import { Markdown } from "@/components/common/markdown";
import { SciTypeIcon } from "@/components/sci/sci-type-icon";
import { SciActions } from "@/components/sci/sci-actions";
import { VersionHistory } from "@/components/sci/version-history";
import { CompareBar } from "@/components/sci/compare-bar";
import { DiffViewer } from "@/components/diff/diff-viewer";
import { DiffExplainer } from "@/components/ai/diff-explainer";
import { VersionTree } from "@/components/sci/version-tree";
import { DependenciesPanel } from "@/components/sci/dependencies-panel";
import { AttachmentsPanel } from "@/components/sci/attachments-panel";
import { SCI_TYPE_META } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "content", label: "Content" },
  { id: "history", label: "History" },
  { id: "compare", label: "Compare" },
  { id: "tree", label: "Version tree" },
  { id: "dependencies", label: "Dependencies" },
] as const;
type Tab = (typeof TABS)[number]["id"];

type Params = { projectId: string; sciId: string };
type Search = { tab?: string; v?: string; from?: string; to?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { projectId, sciId } = await params;
  const sci = await getSciDetail(projectId, sciId);
  return { title: sci ? `${sci.key} ${sci.name}` : "Item" };
}

export default async function SciDetailPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const { projectId, sciId } = await params;
  const sp = await searchParams;
  const { actor } = await requireProjectAccess(projectId);
  const sci = await getSciDetail(projectId, sciId);
  if (!sci) notFound();

  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "content";
  const base = `/p/${projectId}/items/${sci.id}`;
  const lang = languageFor(sci.type, sci.tags);
  const baselinesByVersion = new Map<string, { id: string; name: string }[]>();
  for (const bi of sci.baselineItems) {
    const list = baselinesByVersion.get(bi.versionId) ?? [];
    list.push({ id: bi.baseline.id, name: bi.baseline.name });
    baselinesByVersion.set(bi.versionId, list);
  }
  const versionsNewest = [...sci.versions].sort((a, b) => compareVersions(b.version, a.version) || +b.createdAt - +a.createdAt);
  const editable = can(actor, "sci.editDraft", { ownerId: sci.ownerId, status: sci.status }).allowed;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <SciTypeIcon type={sci.type} className="mt-1 size-9" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                <KeyText>{sci.key}</KeyText>
                <span aria-hidden="true">·</span>
                <span>{SCI_TYPE_META[sci.type].label}</span>
                <span aria-hidden="true">·</span>
                <KeyText>{sci.currentVersion ? versionLabel(sci.currentVersion.version) : "no version"}</KeyText>
              </div>
              <h1 className="text-h1">{sci.name}</h1>
              {sci.description && <p className="max-w-3xl text-muted-foreground">{sci.description}</p>}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-small text-muted-foreground">
                <SciStatusChip status={sci.status} />
                <span className="inline-flex items-center gap-1.5">
                  <UserAvatar name={sci.owner.name} color={sci.owner.avatarColor} size={18} /> Owner {sci.owner.name}
                </span>
                {sci.tags.map((t) => (
                  <span key={t}>#{t}</span>
                ))}
              </div>
            </div>
          </div>
          <SciActions
            projectId={projectId}
            sciId={sci.id}
            sciKey={sci.key}
            canEdit={editable}
            canRequestReview={can(actor, "sci.requestReview", { ownerId: sci.ownerId, status: sci.status }).allowed}
          />
        </div>
        {sci.status === "BASELINED" && (
          <p className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-small text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-primary-ink" aria-hidden="true" />
            <span>
              <strong className="text-foreground">Baselined — read-only.</strong> Changing this item requires an approved change request: a developer assigned on the ECO
              checks it out, edits it and checks it in as a new version.
            </span>
          </p>
        )}
        {sci.status === "CHECKED_OUT" && sci.checkedOutBy && sci.checkedOutAt && (
          <p className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-small">
            <Lock className="size-3.5 text-warning-ink" aria-hidden="true" /> Locked by {sci.checkedOutBy.name} since <RelativeTime date={sci.checkedOutAt} />
          </p>
        )}
        {sci.status === "UNDER_REVIEW" && (
          <p className="rounded-lg border border-info/40 bg-info/10 px-3 py-2 text-small">
            Under review — ready to be frozen in a baseline. Direct edits are closed; after baselining, changes go through a change request.
          </p>
        )}
      </header>

      {/* Tabs */}
      <nav aria-label="Item sections" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "content" ? base : `${base}?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 whitespace-nowrap transition-colors",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {t.id === "history" && <span className="ml-1.5 font-mono text-[11px] text-muted-foreground tabular">{sci.versions.length}</span>}
            {t.id === "dependencies" && (
              <span className="ml-1.5 font-mono text-[11px] text-muted-foreground tabular">{sci.dependsOn.length + sci.dependents.length}</span>
            )}
          </Link>
        ))}
      </nav>

      {tab === "content" && <ContentTab sci={sci} versionId={sp.v} lang={lang} baselinesByVersion={baselinesByVersion} base={base} />}
      {tab === "content" && (
        <AttachmentsPanel
          projectId={projectId}
          sciId={sci.id}
          canUpload={can(actor, "sci.attach", { ownerId: sci.ownerId }).allowed}
          currentUserId={actor.id}
          isAdmin={actor.roles.includes("ADMIN")}
          attachments={sci.attachments.map((a) => ({
            id: a.id,
            name: a.name,
            size: a.size,
            uploadedBy: a.uploadedBy.name,
            uploadedById: a.uploadedById,
            createdAt: a.createdAt.toISOString(),
          }))}
        />
      )}

      {tab === "history" && (
        <VersionHistory
          projectId={projectId}
          sciId={sci.id}
          base={base}
          canRestore={editable}
          currentVersionId={sci.currentVersionId}
          versions={versionsNewest.map((v) => ({
            id: v.id,
            version: v.version,
            branch: v.branch,
            summary: v.changeSummary,
            createdAt: v.createdAt.toISOString(),
            author: v.author,
            parentId: v.parentVersionId,
            cr: v.cr ? { id: v.cr.id, number: v.cr.number } : null,
            baselines: baselinesByVersion.get(v.id) ?? [],
          }))}
        />
      )}

      {tab === "compare" && <CompareTab sci={sci} versions={versionsNewest} from={sp.from} to={sp.to} lang={lang} base={base} />}

      {tab === "tree" && (
        <VersionTree
          base={base}
          currentVersionId={sci.currentVersionId}
          versions={sci.versions.map((v) => ({
            id: v.id,
            version: v.version,
            branch: v.branch,
            parentId: v.parentVersionId,
            summary: v.changeSummary,
            author: v.author.name,
            authorColor: v.author.avatarColor,
            createdAt: v.createdAt.toISOString(),
            baselines: (baselinesByVersion.get(v.id) ?? []).map((b) => b.name),
          }))}
        />
      )}

      {tab === "dependencies" && <DependenciesTab projectId={projectId} sci={sci} canManage={can(actor, "dependency.manage", {}).allowed} />}
    </div>
  );
}

type Sci = NonNullable<Awaited<ReturnType<typeof getSciDetail>>>;

async function ContentTab({
  sci,
  versionId,
  lang,
  baselinesByVersion,
  base,
}: {
  sci: Sci;
  versionId?: string;
  lang: ReturnType<typeof languageFor>;
  baselinesByVersion: Map<string, { id: string; name: string }[]>;
  base: string;
}) {
  const version = sci.versions.find((v) => v.id === versionId) ?? sci.currentVersion;
  if (!version) return <p className="text-muted-foreground">This item has no versions yet.</p>;
  const isCurrent = version.id === sci.currentVersionId;
  const full = sci.versions.find((v) => v.id === version.id)!;
  const html = lang && version.content ? await highlightToHtml(version.content, lang) : null;
  const baselines = baselinesByVersion.get(version.id) ?? [];
  return (
    <section className="cf-card overflow-hidden" aria-label="Content">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5 text-small text-muted-foreground">
        <KeyText className="text-foreground">{versionLabel(version.version, version.branch)}</KeyText>
        {isCurrent ? (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] text-primary-ink">current</span>
        ) : (
          <Link href={base} className="text-primary-ink hover:underline">
            Viewing an older version — go to current
          </Link>
        )}
        <span className="inline-flex items-center gap-1.5">
          <UserAvatar name={full.author.name} color={full.author.avatarColor} size={16} /> {full.author.name}
        </span>
        <RelativeTime date={version.createdAt} />
        <span className="truncate">“{version.changeSummary}”</span>
        {baselines.map((b) => (
          <Link key={b.id} href={`/p/${sci.projectId}/baselines/${b.id}`} className="inline-flex items-center gap-1 text-primary-ink hover:underline">
            <Milestone className="size-3" aria-hidden="true" /> {b.name}
          </Link>
        ))}
      </div>
      <div className="max-h-[70vh] overflow-auto p-5">
        {!version.content.trim() ? (
          <p className="text-muted-foreground">This version is empty.</p>
        ) : html ? (
          <div className="cf-code" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <Markdown>{version.content}</Markdown>
        )}
      </div>
    </section>
  );
}

async function CompareTab({
  sci,
  versions,
  from,
  to,
  lang,
  base,
}: {
  sci: Sci;
  versions: Sci["versions"];
  from?: string;
  to?: string;
  lang: ReturnType<typeof languageFor>;
  base: string;
}) {
  if (versions.length < 2) return <p className="cf-card p-6 text-muted-foreground">There is only one version, so there is nothing to compare yet.</p>;
  const toV = versions.find((v) => v.id === to) ?? versions.find((v) => v.id === sci.currentVersionId) ?? versions[0]!;
  const fromV = versions.find((v) => v.id === from) ?? versions.find((v) => v.id === toV.parentVersionId) ?? versions.find((v) => v.id !== toV.id)!;
  const diff = await buildDiffView(fromV.content, toV.content, lang);
  return (
    <section className="space-y-4" aria-label="Compare versions">
      <CompareBar
        base={base}
        fromId={fromV.id}
        toId={toV.id}
        options={versions.map((v) => ({ id: v.id, label: versionLabel(v.version, v.branch), summary: v.changeSummary }))}
      />
      {fromV.id !== toV.id && <DiffExplainer key={`${fromV.id}-${toV.id}`} projectId={sci.projectId} fromVersionId={fromV.id} toVersionId={toV.id} />}
      <DiffViewer diff={diff} fromLabel={versionLabel(fromV.version, fromV.branch)} toLabel={versionLabel(toV.version, toV.branch)} />
    </section>
  );
}

async function DependenciesTab({ projectId, sci, canManage }: { projectId: string; sci: Sci; canManage: boolean }) {
  const graph = await getGraph(projectId);
  const impact = analyzeImpact(
    graph.edges.map((e) => ({ from: e.from, to: e.to })),
    [sci.id],
  );
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  return (
    <DependenciesPanel
      projectId={projectId}
      sci={{ id: sci.id, key: sci.key }}
      canManage={canManage}
      dependsOn={sci.dependsOn.map((d) => ({ depId: d.id, depType: d.type, ...d.to }))}
      dependents={sci.dependents.map((d) => ({ depId: d.id, depType: d.type, ...d.from }))}
      candidates={graph.nodes.filter((n) => n.id !== sci.id).map((n) => ({ id: n.id, key: n.key, name: n.name, type: n.type }))}
      impact={{
        total: impact.total,
        countsByLevel: impact.countsByLevel,
        items: impact.impacted.map((i) => ({ id: i.id, key: byId.get(i.id)!.key, name: byId.get(i.id)!.name, level: i.level, path: i.path.map((p) => byId.get(p)!.key) })),
      }}
    />
  );
}
