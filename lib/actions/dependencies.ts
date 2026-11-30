"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { projectAction } from "./_action";
import { recordActivity } from "@/lib/activity";
import { DomainError } from "@/lib/core/errors";
import { detectCycle } from "@/lib/core/impact";
import { DEPENDENCY_TYPES } from "@/lib/core/types";

const id = z.string().min(1);

const addSchema = z.object({
  projectId: id,
  /** The dependent: "from depends on to". */
  fromSciId: id,
  toSciId: id,
  type: z.enum(DEPENDENCY_TYPES),
});

export const addDependency = projectAction(addSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("dependency.manage", {});
  const scis = await tx.sci.findMany({ where: { projectId }, select: { id: true, key: true } });
  const keyOf = new Map(scis.map((s) => [s.id, s.key]));
  if (!keyOf.has(input.fromSciId) || !keyOf.has(input.toSciId)) throw new DomainError("NOT_FOUND", "Configuration item not found.");

  const edges = await tx.dependency.findMany({
    where: { from: { projectId } },
    select: { fromSciId: true, toSciId: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (edges.some((e) => e.fromSciId === input.fromSciId && e.toSciId === input.toSciId)) {
    throw new DomainError("CONFLICT", "That dependency already exists.");
  }
  const cycle = detectCycle(
    edges.map((e) => ({ from: e.fromSciId, to: e.toSciId })),
    { from: input.fromSciId, to: input.toSciId },
  );
  if (cycle) {
    const keys = cycle.map((c) => keyOf.get(c)!);
    throw new DomainError("CYCLE", `This would create a cycle: ${keys.join(" → ")}`, { path: keys });
  }

  const dep = await tx.dependency.create({ data: { fromSciId: input.fromSciId, toSciId: input.toSciId, type: input.type } });
  const [from, to] = [keyOf.get(input.fromSciId), keyOf.get(input.toSciId)];
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "dependency.added",
    entityType: "DEPENDENCY",
    entityId: dep.id,
    summary: `${user.name} recorded that ${from} depends on ${to} (${input.type.replace("_", " ").toLowerCase()})`,
    meta: { from, to, type: input.type },
  });
  revalidatePath(`/p/${projectId}`, "layout");
  return { id: dep.id };
});

const removeSchema = z.object({ projectId: id, dependencyId: id });

export const removeDependency = projectAction(removeSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("dependency.manage", {});
  const dep = await tx.dependency.findFirst({
    where: { id: input.dependencyId, from: { projectId } },
    include: { from: { select: { key: true } }, to: { select: { key: true } } },
  });
  if (!dep) throw new DomainError("NOT_FOUND", "Dependency not found.");
  await tx.dependency.delete({ where: { id: dep.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "dependency.removed",
    entityType: "DEPENDENCY",
    entityId: dep.id,
    summary: `${user.name} removed the dependency ${dep.from.key} → ${dep.to.key}`,
    meta: { from: dep.from.key, to: dep.to.key, type: dep.type },
  });
  revalidatePath(`/p/${projectId}`, "layout");
  return { removed: true };
});
