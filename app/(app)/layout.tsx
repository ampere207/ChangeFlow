import { AppShell, type ShellData } from "@/components/shell/app-shell";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import type { Role } from "@/lib/core/types";
import { queueCounts } from "@/lib/queries/queue";
import { aiEnabled } from "@/lib/ai/client";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [memberships, notifications, unreadCount] = await Promise.all([
    prisma.projectMember.findMany({
      where: { userId: user.id },
      select: { roles: true, project: { select: { id: true, name: true } } },
      orderBy: { project: { createdAt: "asc" } },
    }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.notification.count({ where: { userId: user.id, read: false } }),
  ]);

  const data: ShellData = {
    user,
    projects: memberships.map((m) => ({ id: m.project.id, name: m.project.name, roles: m.roles as Role[] })),
    notifications: notifications.map((n) => ({ id: n.id, title: n.title, link: n.link, read: n.read, createdAt: n.createdAt.toISOString() })),
    unreadCount,
    aiEnabled: aiEnabled(),
    queueCounts: await queueCounts(memberships.map((m) => ({ projectId: m.project.id, actor: { id: user.id, roles: m.roles as Role[] } }))),
  };

  return <AppShell data={data}>{children}</AppShell>;
}
