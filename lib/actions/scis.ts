"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { projectAction } from "./_action";
import { notify, recordActivity } from "@/lib/activity";
import { DomainError } from "@/lib/core/errors";
import { SCI_TYPES } from "@/lib/core/types";
import { BRANCH_NAME_RE, nextVersionNumber, parseVersion, versionLabel } from "@/lib/core/versioning";
import { nextSciKey } from "@/lib/keys";

const id = z.string().min(1);
const tags = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(12, "Use at most 12 tags.")
  .default([])
  .transform((t) => [...new Set(t)]);

async function loadSci(tx: Prisma.TransactionClient, projectId: string, sciId: string) {
  const sci = await tx.sci.findFirst({ where: { id: sciId, projectId }, include: { currentVersion: true } });
  if (!sci) throw new DomainError("NOT_FOUND", "Configuration item not found.");
  return sci;
}

const revalidateSci = (projectId: string, sciId?: string) => {
  revalidatePath(`/p/${projectId}/items`);
  if (sciId) revalidatePath(`/p/${projectId}/items/${sciId}`);
  revalidatePath(`/p/${projectId}/graph`);
};

// ─── Register ───────────────────────────────────────────────────────────────

const createSchema = z.object({
  projectId: id,
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
  type: z.enum(SCI_TYPES),
  description: z.string().trim().max(2000).default(""),
  tags,
  content: z.string().max(500_000).default(""),
});

/** Register a new SCI (DRAFT) with its first version 1.0. */
export const createSci = projectAction(createSchema, async ({ input, user, tx, authorize, projectId }) => {
  authorize("sci.create", {});
  const key = await nextSciKey(tx, projectId, input.type);
  const sci = await tx.sci.create({
    data: { projectId, key, name: input.name, type: input.type, description: input.description, tags: input.tags, ownerId: user.id },
  });
  const v = parseVersion("1.0");
  const version = await tx.sciVersion.create({
    data: { sciId: sci.id, version: "1.0", major: v.major, minor: v.minor, content: input.content, changeSummary: "Initial version", authorId: user.id },
  });
  await tx.sci.update({ where: { id: sci.id }, data: { currentVersionId: version.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.registered",
    entityType: "SCI",
    entityId: sci.id,
    summary: `${user.name} registered ${key} ${input.name}`,
    meta: { key, type: input.type, version: "1.0" },
  });
  revalidateSci(projectId);
  return { id: sci.id, key };
});

// ─── Draft editing ──────────────────────────────────────────────────────────

const detailsSchema = z.object({
  projectId: id,
  sciId: id,
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).default(""),
  tags,
});

export const updateSciDetails = projectAction(detailsSchema, async ({ input, user, tx, authorize, projectId }) => {
  const sci = await loadSci(tx, projectId, input.sciId);
  authorize("sci.editDraft", { ownerId: sci.ownerId, status: sci.status });
  await tx.sci.update({ where: { id: sci.id }, data: { name: input.name, description: input.description, tags: input.tags } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.details_updated",
    entityType: "SCI",
    entityId: sci.id,
    summary: `${user.name} updated the details of ${sci.key}`,
  });
  revalidateSci(projectId, sci.id);
  return { ok: true };
});

const saveVersionSchema = z.object({
  projectId: id,
  sciId: id,
  content: z.string().max(500_000),
  changeSummary: z.string().trim().min(3, "Describe what changed (at least 3 characters).").max(500),
  /** Optional variant name; empty = main line. */
  branch: z
    .string()
    .trim()
    .max(40)
    .refine((b) => b === "" || BRANCH_NAME_RE.test(b), "Variant names use lowercase words joined by hyphens, e.g. mobile-variant.")
    .default(""),
  /** Required when starting a new variant. */
  parentVersionId: z.string().optional(),
});

/** Save a draft edit as a new version (drafts only — history is never rewritten). */
export const saveSciVersion = projectAction(saveVersionSchema, async ({ input, user, tx, authorize, projectId }) => {
  const sci = await loadSci(tx, projectId, input.sciId);
  authorize("sci.editDraft", { ownerId: sci.ownerId, status: sci.status });

  const existing = await tx.sciVersion.findMany({
    where: { sciId: sci.id },
    select: { id: true, version: true, branch: true, content: true, major: true, minor: true },
    orderBy: [{ major: "desc" }, { minor: "desc" }],
  });
  const branch = input.branch || null;
  const onLine = existing.filter((v) => v.branch === branch);
  let parent: (typeof existing)[number] | null = onLine[0] ?? null;
  if (branch && !parent) {
    parent = existing.find((v) => v.id === input.parentVersionId) ?? null;
    if (!parent) throw new DomainError("VALIDATION", "Pick the version this variant starts from.");
  }
  if (!branch) parent = existing.find((v) => v.id === sci.currentVersionId) ?? parent;
  if (parent && parent.content === input.content) throw new DomainError("VALIDATION", "Nothing changed since the last version.");

  const number = nextVersionNumber(existing, { branch, parentVersion: parent?.version });
  const { major, minor } = parseVersion(number);
  const version = await tx.sciVersion.create({
    data: {
      sciId: sci.id,
      version: number,
      major,
      minor,
      branch,
      content: input.content,
      changeSummary: input.changeSummary,
      authorId: user.id,
      parentVersionId: parent?.id ?? null,
    },
  });
  if (!branch) await tx.sci.update({ where: { id: sci.id }, data: { currentVersionId: version.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.version_saved",
    entityType: "VERSION",
    entityId: version.id,
    summary: `${user.name} saved ${sci.key} ${versionLabel(number, branch)}: ${input.changeSummary}`,
    meta: { sciId: sci.id, key: sci.key, version: number, branch, from: parent?.version ?? null },
  });
  revalidateSci(projectId, sci.id);
  return { versionId: version.id, version: number };
});

const restoreSchema = z.object({ projectId: id, sciId: id, versionId: id });

/** Restore = a new main-line version with the old content (spec §5.2). Baselined items need a change request. */
export const restoreSciVersion = projectAction(restoreSchema, async ({ input, user, tx, authorize, projectId }) => {
  const sci = await loadSci(tx, projectId, input.sciId);
  authorize("sci.editDraft", { ownerId: sci.ownerId, status: sci.status });
  const old = await tx.sciVersion.findFirst({ where: { id: input.versionId, sciId: sci.id } });
  if (!old) throw new DomainError("NOT_FOUND", "Version not found.");
  if (sci.currentVersion && sci.currentVersion.content === old.content) {
    throw new DomainError("VALIDATION", `The current version already has the content of ${versionLabel(old.version, old.branch)}.`);
  }
  const existing = await tx.sciVersion.findMany({ where: { sciId: sci.id }, select: { version: true, branch: true } });
  const number = nextVersionNumber(existing);
  const { major, minor } = parseVersion(number);
  const label = versionLabel(old.version, old.branch);
  const version = await tx.sciVersion.create({
    data: {
      sciId: sci.id,
      version: number,
      major,
      minor,
      content: old.content,
      changeSummary: `Restored ${label}`,
      authorId: user.id,
      parentVersionId: sci.currentVersionId,
    },
  });
  await tx.sci.update({ where: { id: sci.id }, data: { currentVersionId: version.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.version_restored",
    entityType: "VERSION",
    entityId: version.id,
    summary: `${user.name} restored ${sci.key} ${label} as v${number}`,
    meta: { sciId: sci.id, key: sci.key, version: number, restoredFrom: old.version },
  });
  revalidateSci(projectId, sci.id);
  return { version: number };
});

const reviewSchema = z.object({ projectId: id, sciId: id });

/** DRAFT → UNDER_REVIEW (EXECUTION_PLAN D1). After this, only a baseline + change request can change it. */
export const requestSciReview = projectAction(reviewSchema, async ({ input, user, tx, authorize, projectId }) => {
  const sci = await loadSci(tx, projectId, input.sciId);
  authorize("sci.requestReview", { ownerId: sci.ownerId, status: sci.status });
  await tx.sci.update({ where: { id: sci.id }, data: { status: "UNDER_REVIEW" } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.review_requested",
    entityType: "SCI",
    entityId: sci.id,
    summary: `${user.name} sent ${sci.key} for review at v${sci.currentVersion?.version ?? "?"}`,
    meta: { key: sci.key },
  });
  const reviewers = await tx.projectMember.findMany({ where: { projectId, roles: { hasSome: ["REVIEWER", "CCA"] } }, select: { userId: true } });
  await notify(
    tx,
    reviewers.map((r) => r.userId),
    { projectId, type: "sci.review_requested", title: `${sci.key} ${sci.name} is ready for review`, link: `/p/${projectId}/items/${sci.id}` },
    user.id,
  );
  revalidateSci(projectId, sci.id);
  return { status: "UNDER_REVIEW" as const };
});
