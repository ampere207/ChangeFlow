import type { Metadata } from "next";
import { requireProjectAccess } from "@/lib/session";
import { getGraph } from "@/lib/queries/scis";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { DependencyGraph } from "@/components/graph/dependency-graph";
import { Network } from "lucide-react";

export const metadata: Metadata = { title: "Dependency graph" };

export default async function GraphPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ simulate?: string }> }) {
  const { projectId } = await params;
  const { simulate } = await searchParams;
  await requireProjectAccess(projectId);
  const graph = await getGraph(projectId);
  const initial = (simulate ?? "").split(",").filter((id) => graph.nodes.some((n) => n.id === id));
  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Dependency graph"
        description="Arrows point from an item to the items that depend on it — the direction a change ripples. Select items and simulate a change."
      />
      {graph.nodes.length === 0 ? (
        <EmptyState icon={Network} title="Register configuration items and their dependencies to see the graph." />
      ) : (
        <DependencyGraph projectId={projectId} graph={graph} initialSelection={initial} />
      )}
    </div>
  );
}
