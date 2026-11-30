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

const deleteSchema = z.object({ projectId: id, attachmentId: id });

export const deleteAttachment = projectAction(deleteSchema, async ({ input, user, tx, authorize, projectId }) => {
  const att = await tx.attachment.findFirst({ where: { id: input.attachmentId, projectId }, include: { sci: { select: { key: true } } } });
  if (!att) throw new DomainError("NOT_FOUND", "File not found.");
  authorize("attachment.delete", { uploadedById: att.uploadedById });
  await tx.attachment.delete({ where: { id: att.id } });
  await recordActivity(tx, {
    projectId,
    actorId: user.id,
    type: "sci.attachment_removed",
    entityType: "SCI",
    entityId: att.sciId ?? att.id,
    summary: `${user.name} removed ${att.name}${att.sci ? ` from ${att.sci.key}` : ""}`,
  });
  await storage.delete(att.storageKey);
  if (att.sciId) revalidatePath(`/p/${projectId}/items/${att.sciId}`);
  return { removed: true };
});
