import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { compareVersions, versionLabel } from "@/lib/core/versioning";
import { getSciDetail } from "@/lib/queries/scis";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { SciEditForm } from "@/components/sci/sci-edit-form";

export const metadata: Metadata = { title: "Edit draft" };

export default async function EditSciPage({ params }: { params: Promise<{ projectId: string; sciId: string }> }) {
  const { projectId, sciId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  const sci = await getSciDetail(projectId, sciId);
  if (!sci) notFound();
  const back = `/p/${projectId}/items/${sci.id}`;

  const perm = can(actor, "sci.editDraft", { ownerId: sci.ownerId, status: sci.status });
  if (!perm.allowed) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={`Edit ${sci.key}`} />
        <EmptyState
          icon={Lock}
          title={perm.reason}
          action={
            <Button asChild variant="outline">
              <Link href={back}>Back to {sci.key}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const versions = [...sci.versions].sort((a, b) => compareVersions(b.version, a.version));
  const branches = [...new Set(sci.versions.map((v) => v.branch).filter((b): b is string => !!b))];
  const latestByBranch: Record<string, { id: string; content: string }> = {};
  for (const b of branches) {
    const v = versions.find((x) => x.branch === b)!;
    latestByBranch[b] = { id: v.id, content: v.content };
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={`Edit ${sci.key}`}
        description={`Draft edits are saved as new versions — current is ${sci.currentVersion ? versionLabel(sci.currentVersion.version) : "none"}.`}
      />
      <SciEditForm
        projectId={projectId}
        back={back}
        sci={{ id: sci.id, key: sci.key, type: sci.type, name: sci.name, description: sci.description, tags: sci.tags }}
        currentContent={sci.currentVersion?.content ?? ""}
        branches={branches}
        latestByBranch={latestByBranch}
        versions={versions.map((v) => ({ id: v.id, label: versionLabel(v.version, v.branch), content: v.content }))}
      />
    </div>
  );
}
