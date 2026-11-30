"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAction } from "./_action";
import { assertCan } from "@/lib/core/permissions";
import { recordActivity } from "@/lib/activity";

const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  description: z.string().trim().max(500).default(""),
});

export const createProject = userAction(createProjectSchema, async ({ input, user, tx }) => {
  const [adminCount, projectCount] = await Promise.all([
    tx.projectMember.count({ where: { userId: user.id, roles: { has: "ADMIN" } } }),
    tx.project.count(),
  ]);
  assertCan(null, "project.create", { isAdminSomewhere: adminCount > 0, anyProjectExists: projectCount > 0 });

  const project = await tx.project.create({
    data: { ...input, members: { create: { userId: user.id, roles: ["ADMIN"] } } },
  });
  await recordActivity(tx, {
    projectId: project.id,
    actorId: user.id,
    type: "project.created",
    entityType: "PROJECT",
    entityId: project.id,
    summary: `${user.name} created project ${project.name}`,
  });
  revalidatePath("/projects");
  return { id: project.id };
});
