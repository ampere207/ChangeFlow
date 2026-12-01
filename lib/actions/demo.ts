"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { seedCampusConnect } from "@/prisma/seed-data/seed-campusconnect";
import { canLoadDemo } from "@/lib/demo-access";
import type { ActionResult } from "./_action";

/** "Load demo data" (spec §8 empty states): recreates CampusConnect and makes the caller an admin of it. */
export async function loadDemoData(): Promise<ActionResult<{ projectId: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: "UNAUTHENTICATED", error: "Please sign in again." };
  if (!(await canLoadDemo(user.id))) return { ok: false, code: "FORBIDDEN_ROLE", error: "Only an admin of the demo project can reload it (and only in demo mode)." };
  try {
    const { projectId } = await seedCampusConnect(prisma, { extraAdminUserId: user.id });
    revalidatePath("/", "layout");
    return { ok: true, data: { projectId } };
  } catch (e) {
    console.error("[demo] seeding failed", e);
    return { ok: false, code: "INTERNAL", error: "Loading the demo data failed. Check the server log." };
  }
}
