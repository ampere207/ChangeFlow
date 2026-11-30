import { Boxes, GitPullRequestArrow, Milestone, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/session";
import { PageHeader } from "@/components/common/page-header";

export default async function DashboardPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { project } = await requireProjectAccess(projectId);
  const [scis, crs, baselines, members] = await Promise.all([
    prisma.sci.count({ where: { projectId } }),
    prisma.changeRequest.count({ where: { projectId } }),
    prisma.baseline.count({ where: { projectId } }),
    prisma.projectMember.count({ where: { projectId } }),
  ]);
  const stats = [
    { label: "Configuration items", value: scis, icon: Boxes },
    { label: "Change requests", value: crs, icon: GitPullRequestArrow },
    { label: "Baselines", value: baselines, icon: Milestone },
    { label: "Members", value: members, icon: Users },
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={project.name} description={project.description || "Project dashboard"} />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className="cf-card p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{s.label}</span>
              <s.icon className="size-4" aria-hidden="true" />
            </div>
            <div className="mt-2 font-heading text-kpi font-bold tabular">{s.value}</div>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-small text-muted-foreground">Charts, KPIs and “My queue” arrive in Phase 4.</p>
    </div>
  );
}
