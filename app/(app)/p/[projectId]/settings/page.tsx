import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireProjectAccess } from "@/lib/session";
import { can } from "@/lib/core/permissions";
import type { Role } from "@/lib/core/types";
import { PageHeader } from "@/components/common/page-header";
import { MembersTable } from "@/components/members/members-table";
import { AddMemberDialog } from "@/components/members/add-member-dialog";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor } = await requireProjectAccess(projectId);
  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true, email: true, avatarColor: true } } },
    orderBy: { user: { name: "asc" } },
  });
  const canManage = can(actor, "members.manage", {}).allowed;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Members & roles"
        description="Roles are per project; a member can hold several. Nobody may review or audit their own change."
        actions={canManage && <AddMemberDialog projectId={projectId} />}
      />
      <MembersTable
        projectId={projectId}
        currentUserId={actor.id}
        canManage={canManage}
        members={members.map((m) => ({ id: m.id, roles: m.roles as Role[], user: m.user }))}
      />
    </div>
  );
}
