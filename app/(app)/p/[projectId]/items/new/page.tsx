import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { PageHeader } from "@/components/common/page-header";
import { SciRegisterForm } from "@/components/sci/sci-register-form";

export const metadata: Metadata = { title: "Register SCI" };

export default async function NewSciPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  if (!can(actor, "sci.create", {}).allowed) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Register a configuration item" description="It starts as a draft at v1.0. Send it for review when it's ready to be baselined." />
      <SciRegisterForm projectId={projectId} />
    </div>
  );
}
