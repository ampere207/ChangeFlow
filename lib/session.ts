import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/core/permissions";
import type { Role } from "@/lib/core/types";

export type SessionUser = { id: string; name: string; email: string; avatarColor: string };

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  // Re-read from the DB so deleted users / renamed users are reflected immediately.
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, avatarColor: true },
  });
  return user;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export const getActor = cache(async (projectId: string, userId: string): Promise<Actor | null> => {
  const m = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { roles: true },
  });
  return m ? { id: userId, roles: m.roles as Role[] } : null;
});

/** For project pages: the signed-in user must be a member of the project, otherwise 404. */
export async function requireProjectAccess(projectId: string) {
  const user = await requireUser();
  const [project, actor] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { id: true, name: true, description: true } }),
    getActor(projectId, user.id),
  ]);
  if (!project || !actor) notFound();
  return { user, project, actor };
}

/** Is the user ADMIN in at least one project? (gates project creation) */
export async function isAdminSomewhere(userId: string) {
  const n = await prisma.projectMember.count({ where: { userId, roles: { has: "ADMIN" } } });
  return n > 0;
}
