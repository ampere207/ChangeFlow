import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { listScis } from "@/lib/queries/scis";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { SciRegistry } from "@/components/sci/sci-registry";

export const metadata: Metadata = { title: "Configuration items" };

export default async function ItemsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  const scis = await listScis(projectId);
  const mayCreate = can(actor, "sci.create", {}).allowed;
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Configuration items"
        description="Every software configuration item (SCI) under change control, with its current version and status."
        actions={
          mayCreate && (
            <Button asChild>
              <Link href={`/p/${projectId}/items/new`}>
                <Plus aria-hidden="true" /> Register SCI
              </Link>
            </Button>
          )
        }
      />
      <SciRegistry projectId={projectId} scis={scis} mayCreate={mayCreate} />
    </div>
  );
}
