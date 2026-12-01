"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { projectAction } from "./_action";
import { recordActivity } from "@/lib/activity";
import { DomainError } from "@/lib/core/errors";
import { MAX_UPLOAD_BYTES, newStorageKey, storage } from "@/lib/storage";

const id = z.string().min(1);

const uploadSchema = z.object({
  projectId: id,
  sciId: id,
  file: z
    .instanceof(File, { message: "Choose a file to upload." })
    .refine((f) => f.size > 0, "The file is empty.")
    .refine((f) => f.size <= MAX_UPLOAD_BYTES, "Files can be at most 10 MB."),
});

export const uploadSciAttachment = projectAction(uploadSchema, async ({ input, user, tx, authorize, projectId }) => {
  const sci = await tx.sci.findFirst({ where: { id: input.sciId, projectId } });
  if (!sci) throw new DomainError("NOT_FOUND", "Configuration item not found.");
  authorize("sci.attach", { ownerId: sci.ownerId });

  const key = newStorageKey(projectId);
  await storage.put(key, new Uint8Array(await input.file.arrayBuffer()));
  try {
    const att = await tx.attachment.create({
      data: {
        projectId,
        sciId: sci.id,
        name: input.file.name.slice(0, 200) || "file",
        size: input.file.size,
        mimeType: input.file.type || "application/octet-stream",
        storageKey: key,
        uploadedById: user.id,
      },
    });
    await recordActivity(tx, {
      projectId,
      actorId: user.id,
      type: "sci.attachment_added",
      entityType: "SCI",
      entityId: sci.id,
      summary: `${user.name} attached ${att.name} to ${sci.key}`,
      meta: { attachmentId: att.id, size: att.size },
    });
    revalidatePath(`/p/${projectId}/items/${sci.id}`);
    return { id: att.id };
  } catch (e) {
    await storage.delete(key);
    throw e;
  }
});

const uploadCrSchema = z.object({
  projectId: id,
  crId: id,
  file: z
    .instanceof(File, { message: "Choose a file to upload." })
    .refine((f) => f.size > 0, "The file is empty.")
    .refine((f) => f.size <= MAX_UPLOAD_BYTES, "Files can be at most 10 MB."),
});

/** Attachments on a change request (spec §5.4) — any member may add evidence such as screenshots. */
export const uploadCrAttachment = projectAction(uploadCrSchema, async ({ input, user, tx, authorize, projectId }) => {
  const cr = await tx.changeRequest.findFirst({ where: { id: input.crId, projectId } });
  if (!cr) throw new DomainError("NOT_FOUND", "Change request not found.");
  authorize("cr.comment", {});
  const key = newStorageKey(projectId);
  await storage.put(key, new Uint8Array(await input.file.arrayBuffer()));
  try {
    const att = await tx.attachment.create({
      data: {
        projectId,
        crId: cr.id,
        name: input.file.name.slice(0, 200) || "file",
        size: input.file.size,
        mimeType: input.file.type || "application/octet-stream",
        storageKey: key,
        uploadedById: user.id,
      },
    });
    await recordActivity(tx, {
      projectId,
      actorId: user.id,
      type: "cr.attachment_added",
      entityType: "CR",
      entityId: cr.id,
      summary: `${user.name} attached ${att.name} to CR-${String(cr.number).padStart(3, "0")}`,
      meta: { crId: cr.id, attachmentId: att.id, size: att.size },
    });
    revalidatePath(`/p/${projectId}/changes/${cr.id}`);
    return { id: att.id };
  } catch (e) {
    await storage.delete(key);
    throw e;
  }
});

const deleteSchema = z.object({ projectId: id, attachmentId: id });

export const deleteAttachment = projectAction(deleteSchema, async ({ input, user, tx, authorize, projectId }) => {
  const att = await tx.attachment.findFirst({ where: { id: input.attachmentId, projectId }, include: { sci: { select: { key: true } }, cr: { select: { number: true } } } });
  if (!att) throw new DomainError("NOT_FOUND", "File not found.");
  authorize("attachment.delete", { uploadedById: att.uploadedById });
  await tx.attachment.delete({ where: { id: att.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.attachment_removed",
    entityType: att.crId ? "CR" : "SCI",
    entityId: att.crId ?? att.sciId ?? att.id,
    summary: `${user.name} removed ${att.name}${att.sci ? ` from ${att.sci.key}` : att.cr ? ` from CR-${String(att.cr.number).padStart(3, "0")}` : ""}`,
    meta: att.crId ? { crId: att.crId } : {},
  });
  await storage.delete(att.storageKey);
  if (att.sciId) revalidatePath(`/p/${projectId}/items/${att.sciId}`);
  if (att.crId) revalidatePath(`/p/${projectId}/changes/${att.crId}`);
  return { removed: true };
});
