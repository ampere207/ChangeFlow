import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/session";
import { compareVersions, nextVersionNumber, versionLabel } from "@/lib/core/versioning";
import { formatCrNumber } from "@/lib/core/types";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { WorkEditor } from "@/components/changes/cr/work-editor";

export const metadata: Metadata = { title: "Working copy" };

export default async function WorkPage({ params }: { params: Promise<{ projectId: string; crId: string; taskId: string }> }) {
  const { projectId, crId, taskId } = await params;
  const { user } = await requireProjectAccess(projectId);
  const task = await prisma.ecoTask.findFirst({
    where: { id: taskId, eco: { crId, cr: { projectId } } },
    include: {
      eco: { include: { cr: { select: { number: true, title: true } } } },
      sci: { include: { currentVersion: true, versions: { select: { id: true, version: true, branch: true, content: true, changeSummary: true } } } },
    },
  });
  if (!task) notFound();
  const back = `/p/${projectId}/changes/${crId}?tab=work`;
  const crKey = formatCrNumber(task.eco.cr.number);

  if (task.status !== "CHECKED_OUT" || task.sci.checkedOutById !== user.id) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState
          icon={Lock}
          title={task.status === "CHECKED_IN" ? `${task.sci.key} is already checked in for ${crKey}.` : `Only the developer who checked out ${task.sci.key} can edit its working copy.`}
          action={
            <Button asChild variant="outline">
              <Link href={back}>Back to {crKey}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const versions = [...task.sci.versions].sort((a, b) => compareVersions(b.version, a.version));
  return (
    <WorkEditor
      projectId={projectId}
      taskId={task.id}
      back={back}
      crKey={crKey}
      crTitle={task.eco.cr.title}
      task={{ description: task.description, dueDate: task.dueDate.toISOString() }}
      sci={{ key: task.sci.key, name: task.sci.name, type: task.sci.type, checkedOutAt: task.sci.checkedOutAt!.toISOString() }}
      current={{ label: versionLabel(task.sci.currentVersion?.version ?? "1.0"), content: task.sci.currentVersion?.content ?? "" }}
      nextLabel={versionLabel(nextVersionNumber(task.sci.versions))}
      workingCopy={task.sci.workingCopy ?? task.sci.currentVersion?.content ?? ""}
      versions={versions.map((v) => ({ id: v.id, label: versionLabel(v.version, v.branch), summary: v.changeSummary, content: v.content }))}
    />
  );
}
