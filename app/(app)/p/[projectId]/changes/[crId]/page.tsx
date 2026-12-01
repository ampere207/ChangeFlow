import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { analyzeImpact } from "@/lib/core/impact";
import { prefillAnswers } from "@/lib/core/audit";
import { formatCrNumber, type CrStatus } from "@/lib/core/types";
import { getAllowedTransitions, LIFECYCLE } from "@/lib/core/workflow";
import { versionLabel } from "@/lib/core/versioning";
import { crActivity, crTransitionContext, getChangeRequest, projectMembers } from "@/lib/queries/changes";
import { getGraph } from "@/lib/queries/scis";
import { auditInputs } from "@/lib/services/change-control";
import { buildDiffView } from "@/lib/diff/build";
import { languageFor } from "@/lib/highlight";
import { CrStatusChip } from "@/components/common/status-chip";
import { KeyText } from "@/components/common/key-text";
import { RelativeTime } from "@/components/common/relative-time";
import { UserAvatar } from "@/components/common/user-avatar";
import { Markdown } from "@/components/common/markdown";
import { PriorityBadge, TypeBadge } from "@/components/changes/priority-badge";
import { LifecycleStepper } from "@/components/changes/cr/lifecycle-stepper";
import { CrActionBar } from "@/components/changes/cr/cr-action-bar";
import { CommentsThread } from "@/components/changes/cr/comments-thread";
import { ImpactTab } from "@/components/changes/cr/impact-tab";
import { EvaluationPanel } from "@/components/changes/cr/evaluation-panel";
import { DecisionPanel } from "@/components/changes/cr/decision-panel";
import { WorkPanel } from "@/components/changes/cr/work-panel";
import { ReviewPanel } from "@/components/changes/cr/review-panel";
import { AuditPanel } from "@/components/changes/cr/audit-panel";
import { ActivityTimeline } from "@/components/changes/cr/activity-timeline";
import { AttachmentsPanel } from "@/components/sci/attachments-panel";
import { AiImpactPanel, type ImpactRecord, type ImpactSuggestion } from "@/components/ai/ai-impact-panel";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "impact", label: "Impact" },
  { id: "evaluation", label: "Evaluation" },
  { id: "decision", label: "Decision" },
  { id: "work", label: "ECO & Work" },
  { id: "review", label: "Review" },
  { id: "audit", label: "Audit" },
  { id: "activity", label: "Activity" },
] as const;
type Tab = (typeof TABS)[number]["id"];
type Params = { projectId: string; crId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { projectId, crId } = await params;
  const cr = await prisma.changeRequest.findFirst({ where: { id: crId, projectId }, select: { number: true, title: true } });
  return { title: cr ? `${formatCrNumber(cr.number)} ${cr.title}` : "Change request" };
}

export default async function ChangeRequestPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ tab?: string }> }) {
  const { projectId, crId } = await params;
  const { tab: tabParam } = await searchParams;
  const { actor, user } = await requireProjectAccess(projectId);
  const cr = await getChangeRequest(projectId, crId);
  if (!cr) notFound();

  const tab: Tab = TABS.some((t) => t.id === tabParam) ? (tabParam as Tab) : "overview";
  const key = formatCrNumber(cr.number);
  const base = `/p/${projectId}/changes/${cr.id}`;
  const [tctx, graph, members, activity] = await Promise.all([crTransitionContext(cr), getGraph(projectId), projectMembers(projectId), crActivity(projectId, cr.id)]);
  const allowed = getAllowedTransitions({ status: cr.status, requesterId: cr.requesterId }, actor, tctx).map((t) => t.id);
  const sciById = new Map(graph.nodes.map((n) => [n.id, n]));
  const sciRef = (id: string) => sciById.get(id) ?? { id, key: "?", name: "Unknown item", type: "OTHER" as const, status: "DRAFT" as const, version: null };

  // Furthest lifecycle step ever reached (for REJECTED / DEFERRED / WITHDRAWN the stepper stops there).
  const visited = new Set<string>([cr.status]);
  for (const e of activity) {
    const m = e.meta as { from?: string; to?: string } | null;
    if (m?.from) visited.add(m.from);
    if (m?.to) visited.add(m.to);
  }
  const reached = Math.max(0, ...[...visited].map((s) => LIFECYCLE.indexOf(s as CrStatus)));

  const aiImpactRow = await prisma.aIRecord.findFirst({ where: { projectId, kind: "impact-suggest", subjectId: cr.id }, orderBy: { createdAt: "desc" } });
  const aiImpact: ImpactRecord | null = aiImpactRow
    ? {
        recordId: aiImpactRow.id,
        suggestions: ((aiImpactRow.output as { suggestions?: ImpactSuggestion[] }).suggestions ?? []).filter((s) => sciById.has(s.sciId)),
        accepted: Array.isArray(aiImpactRow.accepted) ? (aiImpactRow.accepted as string[]) : null,
      }
    : null;
  const canEvaluate = can(actor, "cr.evaluate", {}).allowed;
  const crAttachments = await prisma.attachment.findMany({ where: { crId: cr.id }, include: { uploadedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } });

  const impact = analyzeImpact(
    graph.edges.map((e) => ({ from: e.from, to: e.to })),
    cr.relatedSciIds,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <KeyText className="text-foreground">{key}</KeyText>
              <CrStatusChip status={cr.status} />
              <TypeBadge type={cr.type} />
              <PriorityBadge priority={cr.priority} />
            </div>
            <h1 className="text-h1">{cr.title}</h1>
            <p className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
              <UserAvatar name={cr.requester.name} color={cr.requester.avatarColor} size={18} /> Requested by {cr.requester.name} ·{" "}
              <RelativeTime date={cr.createdAt} />
              {cr.closedAt && (
                <>
                  · closed <RelativeTime date={cr.closedAt} />
                </>
              )}
            </p>
          </div>
          <CrActionBar projectId={projectId} crId={cr.id} crKey={key} allowed={allowed} />
        </div>
        <LifecycleStepper status={cr.status} reached={reached} />
      </header>

      <nav aria-label="Change request sections" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "overview" ? base : `${base}?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            scroll={false}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 whitespace-nowrap transition-colors",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <section className="cf-card space-y-4 p-5" aria-label="Description">
              <div>
                <h2 className="mb-1 text-h3">Description</h2>
                <Markdown>{cr.description}</Markdown>
              </div>
              <div>
                <h2 className="mb-1 text-h3">Reason</h2>
                <Markdown>{cr.reason}</Markdown>
              </div>
            </section>
            <AttachmentsPanel
              projectId={projectId}
              crId={cr.id}
              canUpload
              currentUserId={actor.id}
              isAdmin={actor.roles.includes("ADMIN")}
              attachments={crAttachments.map((a) => ({ id: a.id, name: a.name, size: a.size, uploadedBy: a.uploadedBy.name, uploadedById: a.uploadedById, createdAt: a.createdAt.toISOString() }))}
            />
            <CommentsThread
              projectId={projectId}
              crId={cr.id}
              currentUserId={user.id}
              comments={cr.comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString(), author: c.author }))}
            />
          </div>
          <aside className="cf-card h-fit space-y-3 p-4 text-small" aria-label="Details">
            <h2 className="text-h3">Related SCIs</h2>
            {cr.relatedSciIds.length === 0 ? (
              <p className="text-muted-foreground">None suggested by the requester.</p>
            ) : (
              <ul className="space-y-1">
                {cr.relatedSciIds.map((id) => (
                  <li key={id}>
                    <Link href={`/p/${projectId}/items/${id}`} className="font-mono hover:text-primary-ink">
                      {sciRef(id).key}
                    </Link>{" "}
                    <span className="text-muted-foreground">{sciRef(id).name}</span>
                  </li>
                ))}
              </ul>
            )}
            {cr.evaluation && (
              <>
                <h2 className="pt-2 text-h3">Confirmed affected</h2>
                <p className="font-mono">{cr.evaluation.affectedSciIds.map((id) => sciRef(id).key).join(", ")}</p>
              </>
            )}
          </aside>
        </div>
      )}

      {tab === "impact" && (
        <ImpactTab
          projectId={projectId}
          related={cr.relatedSciIds.map((id) => ({ id, key: sciRef(id).key, name: sciRef(id).name }))}
          impacted={impact.impacted.map((i) => ({ id: i.id, key: sciRef(i.id).key, name: sciRef(i.id).name, type: sciRef(i.id).type, level: i.level, path: i.path.map((p) => sciRef(p).key) }))}
          countsByLevel={impact.countsByLevel}
          confirmed={cr.evaluation?.affectedSciIds.map((id) => sciRef(id).key) ?? null}
          aiPanel={<AiImpactPanel projectId={projectId} crId={cr.id} canDecide={canEvaluate && ["SUBMITTED", "UNDER_EVALUATION"].includes(cr.status)} initial={aiImpact} />}
        />
      )}

      {tab === "evaluation" && (
        <EvaluationPanel
          projectId={projectId}
          crId={cr.id}
          crKey={key}
          status={cr.status}
          canEvaluate={canEvaluate}
          aiAccepted={(aiImpact?.accepted ?? []).map((key) => {
            const sug = aiImpact!.suggestions.find((x) => x.sciKey === key)!;
            return { sciId: sug.sciId, reason: sug.reason };
          })}
          evaluation={
            cr.evaluation && {
              evaluator: cr.evaluation.evaluator,
              createdAt: cr.evaluation.createdAt.toISOString(),
              affected: cr.evaluation.affectedSciIds.map((id) => ({ id, key: sciRef(id).key, name: sciRef(id).name })),
              effortDays: cr.evaluation.effortDays,
              riskLevel: cr.evaluation.riskLevel,
              riskDescription: cr.evaluation.riskDescription,
              impactSummary: cr.evaluation.impactSummary,
              testingNeeded: cr.evaluation.testingNeeded,
              alternatives: cr.evaluation.alternatives,
              aiAssisted: cr.evaluation.aiAssisted,
            }
          }
          candidates={graph.nodes.map((n) => ({
            id: n.id,
            key: n.key,
            name: n.name,
            type: n.type,
            suggested: cr.relatedSciIds.includes(n.id) ? "related" : impact.impacted.find((i) => i.id === n.id) ? `impact L${impact.impacted.find((i) => i.id === n.id)!.level}` : null,
          }))}
        />
      )}

      {tab === "decision" && (
        <DecisionPanel
          projectId={projectId}
          crId={cr.id}
          crKey={key}
          status={cr.status}
          allowed={allowed}
          decisions={cr.decisions.map((d) => ({
            id: d.id,
            decision: d.decision,
            comment: d.comment,
            revisitDate: d.revisitDate?.toISOString() ?? null,
            createdAt: d.createdAt.toISOString(),
            decider: d.decider,
          }))}
          ecoDraft={{
            affected: (cr.evaluation?.affectedSciIds ?? []).map((id) => ({ id, key: sciRef(id).key, name: sciRef(id).name, status: sciRef(id).status })),
            developers: members.filter((m) => m.roles.includes("DEVELOPER")).map((m) => ({ id: m.id, name: m.name })),
          }}
        />
      )}

      {tab === "work" && (
        <WorkPanel
          projectId={projectId}
          crId={cr.id}
          crKey={key}
          status={cr.status}
          currentUserId={user.id}
          isAdmin={actor.roles.includes("ADMIN")}
          canIssueEco={allowed.includes("ISSUE_ECO")}
          ecoDraft={{
            affected: (cr.evaluation?.affectedSciIds ?? []).map((id) => ({ id, key: sciRef(id).key, name: sciRef(id).name, status: sciRef(id).status })),
            developers: members.filter((m) => m.roles.includes("DEVELOPER")).map((m) => ({ id: m.id, name: m.name })),
          }}
          eco={
            cr.eco && {
              issuedBy: cr.eco.issuedBy.name,
              createdAt: cr.eco.createdAt.toISOString(),
              tasks: cr.eco.tasks.map((t) => ({
                id: t.id,
                sci: { id: t.sci.id, key: t.sci.key, name: t.sci.name, type: t.sci.type, status: t.sci.status, version: t.sci.currentVersion?.version ?? null },
                lock: t.sci.checkedOutBy && t.sci.checkedOutAt ? { userId: t.sci.checkedOutBy.id, name: t.sci.checkedOutBy.name, at: t.sci.checkedOutAt.toISOString() } : null,
                assignee: t.assignee,
                description: t.description,
                dueDate: t.dueDate.toISOString(),
                status: t.status,
                newVersion: t.newVersion ? { version: t.newVersion.version } : null,
              })),
            }
          }
        />
      )}

      {tab === "review" && <ReviewTab cr={cr} projectId={projectId} actorId={actor.id} canReviewRole={can(actor, "cr.review", { authorIds: [] }).allowed} />}

      {tab === "audit" && <AuditTab cr={cr} projectId={projectId} allowed={allowed} sciKey={(id) => sciRef(id).key} />}

      {tab === "activity" && (
        <ActivityTimeline
          events={activity.map((e) => ({ id: e.id, type: e.type, summary: e.summary, createdAt: e.createdAt.toISOString(), actor: e.actor }))}
        />
      )}
    </div>
  );
}

type Cr = NonNullable<Awaited<ReturnType<typeof getChangeRequest>>>;

async function ReviewTab({ cr, projectId, actorId, canReviewRole }: { cr: Cr; projectId: string; actorId: string; canReviewRole: boolean }) {
  const tasks = (cr.eco?.tasks ?? []).filter((t) => t.newVersion);
  const items = await Promise.all(
    tasks.map(async (t) => {
      const parent = t.newVersion!.parentVersionId ? await prisma.sciVersion.findUnique({ where: { id: t.newVersion!.parentVersionId }, select: { version: true, content: true } }) : null;
      const current = await prisma.sciVersion.findUniqueOrThrow({ where: { id: t.newVersion!.id }, select: { content: true } });
      const diff = await buildDiffView(parent?.content ?? "", current.content, languageFor(t.sci.type, t.sci.tags));
      return {
        sci: { id: t.sci.id, key: t.sci.key, name: t.sci.name },
        fromVersionId: t.newVersion!.parentVersionId,
        toVersionId: t.newVersion!.id,
        fromLabel: parent ? versionLabel(parent.version) : "empty",
        toLabel: versionLabel(t.newVersion!.version),
        summary: t.newVersion!.changeSummary,
        authorIsMe: t.newVersion!.authorId === actorId,
        diff,
        reviews: cr.reviews
          .filter((r) => r.sciId === t.sciId)
          .map((r) => ({ id: r.id, round: r.round, verdict: r.verdict, comment: r.comment, createdAt: r.createdAt.toISOString(), reviewer: r.reviewer })),
      };
    }),
  );
  return <ReviewPanel projectId={projectId} crId={cr.id} status={cr.status} round={cr.reviewRound} canReviewRole={canReviewRole} items={items} />;
}

async function AuditTab({ cr, projectId, allowed, sciKey }: { cr: Cr; projectId: string; allowed: string[]; sciKey: (id: string) => string }) {
  const { checks } = await auditInputs(prisma, cr.id);
  const keyed = checks.map((c) => ({
    ...c,
    evidence: Object.fromEntries(Object.entries(c.evidence).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => (typeof x === "string" ? sciKey(x) : x)) : v])),
  }));
  return (
    <AuditPanel
      projectId={projectId}
      crId={cr.id}
      status={cr.status}
      canAudit={allowed.includes("PASS_AUDIT")}
      checks={keyed}
      prefill={prefillAnswers(checks)}
      audits={cr.audits.map((a) => ({
        id: a.id,
        result: a.result,
        findings: a.findings,
        createdAt: a.createdAt.toISOString(),
        auditor: a.auditor,
        answers: a.answers as Record<string, { value: string; note?: string }>,
      }))}
    />
  );
}
