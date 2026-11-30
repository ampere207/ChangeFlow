"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { projectAction } from "./_action";
import { notify, recordActivity } from "@/lib/activity";
import { isBaselineEligible } from "@/lib/core/audit";
import { DomainError } from "@/lib/core/errors";
import { nextMajor, parseVersion } from "@/lib/core/versioning";

const id = z.string().min(1);

const createSchema = z.object({
  projectId: id,
  name: z.string().trim().min(3, "Name the baseline (e.g. Release 1.1).").max(80),
  description: z.string().trim().max(1000).default(""),
  sciIds: z.array(id).min(1, "Pick at least one configuration item."),
  /** SCIs to bump to the next major version as part of this release (spec §5.2). */
  bumpMajorSciIds: z.array(id).default([]),
});

/**
 * Freeze a set of (SCI, version) pairs as an immutable baseline (spec §5.3).
 * Every chosen SCI must be reviewed (not DRAFT / CHECKED_OUT); they all become BASELINED.
 */
export const createBaseline = projectAction(createSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("baseline.create", {});
  const sciIds = [...new Set(input.sciIds)];
  const bump = new Set(input.bumpMajorSciIds.filter((s) => sciIds.includes(s)));

  if (await tx.baseline.findFirst({ where: { projectId, name: input.name } })) {
    throw new DomainError("CONFLICT", `A baseline named "${input.name}" already exists.`);
  }
  const scis = await tx.sci.findMany({ where: { projectId, id: { in: sciIds } }, include: { currentVersion: true } });
  if (scis.length !== sciIds.length) throw new DomainError("NOT_FOUND", "Some configuration items were not found.");
  const ineligible = scis.filter((s) => !isBaselineEligible(s.status) || !s.currentVersion);
  if (ineligible.length) {
    throw new DomainError(
      "VALIDATION",
      `These items aren't reviewed yet (draft or checked out): ${ineligible.map((s) => s.key).join(", ")}.`,
      { keys: ineligible.map((s) => s.key) },
    );
  }

  const baseline = await tx.baseline.create({ data: { projectId, name: input.name, description: input.description, createdById: user.id } });
  for (const sci of scis) {
    let versionId = sci.currentVersion!.id;
    if (bump.has(sci.id)) {
      const number = nextMajor(sci.currentVersion!.version);
      const { major, minor } = parseVersion(number);
      const v = await tx.sciVersion.create({
        data: {
          sciId: sci.id,
          version: number,
          major,
          minor,
          content: sci.currentVersion!.content,
          changeSummary: `Major version for baseline "${input.name}"`,
          authorId: user.id,
          parentVersionId: sci.currentVersion!.id,
        },
      });
      versionId = v.id;
    }
    await tx.baselineItem.create({ data: { baselineId: baseline.id, sciId: sci.id, versionId } });
    await tx.sci.update({ where: { id: sci.id }, data: { status: "BASELINED", currentVersionId: versionId } });
  }

  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "baseline.created",
    entityType: "BASELINE",
    entityId: baseline.id,
    summary: `${user.name} created baseline "${input.name}" freezing ${scis.length} SCI(s)`,
    meta: { keys: scis.map((s) => s.key), majorBumps: scis.filter((s) => bump.has(s.id)).map((s) => s.key) },
  });
  const members = await tx.projectMember.findMany({ where: { projectId }, select: { userId: true } });
  await notify(
    tx,
    members.map((m) => m.userId),
    { projectId, type: "baseline.created", title: `Baseline "${input.name}" created`, link: `/p/${projectId}/baselines/${baseline.id}` },
    user.id,
  );
  revalidatePath(`/p/${projectId}`, "layout");
  return { id: baseline.id };
});
