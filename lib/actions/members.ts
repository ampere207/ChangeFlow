"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { projectAction } from "./_action";
import { recordActivity } from "@/lib/activity";
import { DomainError } from "@/lib/core/errors";
import { ROLES } from "@/lib/core/types";
import { AVATAR_COLORS } from "@/lib/design/tokens";

const roles = z.array(z.enum(ROLES)).min(1, "Pick at least one role.").transform((r) => [...new Set(r)]);

const addMemberSchema = z.object({
  projectId: z.string().min(1),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  roles,
  /** Needed only when no account exists yet for this email (admin creates the account — spec §5.8). */
  name: z.string().trim().max(80).optional(),
  password: z.string().max(200).optional(),
});

/** Add an existing user by email, or create the account first when it doesn't exist. */
export const addMember = projectAction(addMemberSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("members.manage", {});
  let target = await tx.user.findUnique({ where: { email: input.email } });
  let created = false;
  if (!target) {
    if (!input.name || input.name.length < 2) throw new DomainError("VALIDATION", "No account uses this email yet. Enter a name to create one.");
    if (!input.password || input.password.length < 8) throw new DomainError("VALIDATION", "Set an initial password of at least 8 characters.");
    const count = await tx.user.count();
    target = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, 10),
        avatarColor: AVATAR_COLORS[count % AVATAR_COLORS.length]!,
      },
    });
    created = true;
  }
  const existing = await tx.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: target.id } } });
  if (existing) throw new DomainError("CONFLICT", `${target.name} is already a member of this project.`);

  const member = await tx.projectMember.create({ data: { projectId, userId: target.id, roles: input.roles } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "member.added",
    entityType: "MEMBER",
    entityId: member.id,
    summary: `${user.name} added ${target.name} as ${input.roles.join(", ")}`,
    meta: { userId: target.id, roles: input.roles, accountCreated: created },
  });
  revalidatePath(`/p/${projectId}/settings`);
  return { memberId: member.id, accountCreated: created };
});

async function assertKeepsAnAdmin(tx: Prisma.TransactionClient, projectId: string, memberId: string, nextRoles: string[] | null) {
  if (nextRoles?.includes("ADMIN")) return;
  const admins = await tx.projectMember.findMany({ where: { projectId, roles: { has: "ADMIN" } }, select: { id: true } });
  if (admins.length === 1 && admins[0]!.id === memberId) {
    throw new DomainError("VALIDATION", "A project needs at least one admin. Make someone else admin first.");
  }
}

const updateRolesSchema = z.object({ projectId: z.string().min(1), memberId: z.string().min(1), roles });

export const updateMemberRoles = projectAction(updateRolesSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("members.manage", {});
  const member = await tx.projectMember.findFirst({ where: { id: input.memberId, projectId }, include: { user: true } });
  if (!member) throw new DomainError("NOT_FOUND", "Member not found.");
  await assertKeepsAnAdmin(tx, projectId, member.id, input.roles);
  await tx.projectMember.update({ where: { id: member.id }, data: { roles: input.roles } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "member.roles_changed",
    entityType: "MEMBER",
    entityId: member.id,
    summary: `${user.name} changed ${member.user.name}'s roles to ${input.roles.join(", ")}`,
    meta: { from: member.roles, to: input.roles },
  });
  revalidatePath(`/p/${projectId}`, "layout");
  return { roles: input.roles };
});

const removeSchema = z.object({ projectId: z.string().min(1), memberId: z.string().min(1) });

export const removeMember = projectAction(removeSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("members.manage", {});
  const member = await tx.projectMember.findFirst({ where: { id: input.memberId, projectId }, include: { user: true } });
  if (!member) throw new DomainError("NOT_FOUND", "Member not found.");
  await assertKeepsAnAdmin(tx, projectId, member.id, null);
  await tx.projectMember.delete({ where: { id: member.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "member.removed",
    entityType: "MEMBER",
    entityId: member.id,
    summary: `${user.name} removed ${member.user.name} from the project`,
    meta: { userId: member.userId, roles: member.roles },
  });
  revalidatePath(`/p/${projectId}`, "layout");
  return { removed: true };
});
