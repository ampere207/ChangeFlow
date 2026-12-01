import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { CreateProjectDialog } from "@/components/projects/create-project-dialog";
import { ROLE_META } from "@/components/common/role-meta";
import type { Role } from "@/lib/core/types";
import { canLoadDemo } from "@/lib/demo-access";
import { LoadDemoButton } from "@/components/projects/load-demo-button";
import { DEMO_PROJECT_NAME } from "@/prisma/seed-data/seed-campusconnect";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requireUser();
  const [memberships, projectCount] = await Promise.all([
    prisma.projectMember.findMany({
      where: { userId: user.id },
      include: { project: { include: { _count: { select: { members: true, scis: true, changeRequests: true } } } } },
      orderBy: { project: { createdAt: "asc" } },
    }),
    prisma.project.count(),
  ]);
  const [mayLoadDemo, demoExists] = await Promise.all([canLoadDemo(user.id), prisma.project.count({ where: { name: DEMO_PROJECT_NAME } }).then((n) => n > 0)]);
  const mayCreate = can(null, "project.create", {
    isAdminSomewhere: memberships.some((m) => m.roles.includes("ADMIN")),
    anyProjectExists: projectCount > 0,
  }).allowed;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Projects"
        description="Pick a project to manage its configuration items and changes."
        actions={
          <>
            {mayLoadDemo && <LoadDemoButton exists={demoExists} />}
            {mayCreate && <CreateProjectDialog />}
          </>
        }
      />
      {memberships.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={mayCreate ? "Create your first project to start tracking changes." : "You're not a member of any project yet. Ask an admin to add you."}
          action={
            <div className="flex gap-2">
              {mayCreate && <CreateProjectDialog />}
              {mayLoadDemo && <LoadDemoButton exists={demoExists} />}
            </div>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {memberships.map(({ project, roles }) => (
            <li key={project.id}>
              <Link href={`/p/${project.id}`} className="cf-card group block h-full p-5 transition-colors hover:border-primary/50">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-h3 group-hover:text-primary-ink">{project.name}</h2>
                  <FolderKanban className="size-4 text-muted-foreground" aria-hidden="true" />
                </div>
                <p className="mt-1 line-clamp-2 min-h-[2.75rem] text-muted-foreground">{project.description || "No description."}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-muted-foreground tabular">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" aria-hidden="true" /> {project._count.members}
                  </span>
                  <span>{project._count.scis} SCIs</span>
                  <span>{project._count.changeRequests} CRs</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {(roles as Role[]).map((r) => (
                    <span key={r} className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
                      {ROLE_META[r].label}
                    </span>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
