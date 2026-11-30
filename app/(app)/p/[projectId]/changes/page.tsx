import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { listChangeRequests } from "@/lib/queries/changes";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { ChangeBoard } from "@/components/changes/change-board";

export const metadata: Metadata = { title: "Changes" };

export default async function ChangesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  const crs = await listChangeRequests(projectId, actor);
  return (
    <div className="mx-auto max-w-[1800px]">
      <PageHeader
        title="Change board"
        description="Every change request and where it is in the change-control process."
        actions={
          <Button asChild>
            <Link href={`/p/${projectId}/changes/new`}>
              <Plus aria-hidden="true" /> New change request
            </Link>
          </Button>
        }
      />
      <ChangeBoard projectId={projectId} crs={crs} />
    </div>
  );
}
