"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export async function markNotificationsRead(ids?: string[]) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };
  await prisma.notification.updateMany({
    where: { userId: user.id, read: false, ...(ids ? { id: { in: ids } } : {}) },
    data: { read: true },
  });
  revalidatePath("/", "layout");
  return { ok: true as const };
}
