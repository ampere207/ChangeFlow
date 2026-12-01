import "server-only";
import { prisma } from "@/lib/db";
import { isDemoMode } from "@/lib/demo";
import { DEMO_PROJECT_NAME } from "@/prisma/seed-data/seed-campusconnect";

/** Who may (re)load the demo: anyone when it doesn't exist yet, otherwise only its admins. Demo mode only. */
export async function canLoadDemo(userId: string) {
  if (!isDemoMode()) return false;
  const existing = await prisma.project.findFirst({ where: { name: DEMO_PROJECT_NAME }, select: { id: true } });
  if (!existing) return true;
  const m = await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId: existing.id, userId } } });
  return !!m?.roles.includes("ADMIN");
}

