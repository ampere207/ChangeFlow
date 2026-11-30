import type { Metadata } from "next";
import { requireProjectAccess } from "@/lib/session";
import { listScis } from "@/lib/queries/scis";
import { PageHeader } from "@/components/common/page-header";
import { NewChangeForm } from "@/components/changes/new-change-form";

export const metadata: Metadata = { title: "New change request" };

export default async function NewChangePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireProjectAccess(projectId);
  const scis = await listScis(projectId);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="New change request" description="Describe what should change and why. A developer evaluates its impact before the CCA decides." />
      <NewChangeForm projectId={projectId} scis={scis.map((s) => ({ id: s.id, key: s.key, name: s.name, type: s.type }))} />
    </div>
  );
}
