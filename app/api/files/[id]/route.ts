import { prisma } from "@/lib/db";
import { getActor, getCurrentUser } from "@/lib/session";
import { storage } from "@/lib/storage";

/** Download an attachment. Only members of the attachment's project may read it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const att = await prisma.attachment.findUnique({ where: { id } });
  if (!att || !(await getActor(att.projectId, user.id))) return new Response("Not found", { status: 404 });
  const bytes = await storage.get(att.storageKey);
  if (!bytes) return new Response("File missing from storage", { status: 410 });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": att.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(att.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0",
    },
  });
}
