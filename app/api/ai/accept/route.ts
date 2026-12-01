import { z } from "zod";
import { prisma } from "@/lib/db";
import { getActor, getCurrentUser } from "@/lib/session";
import { recordActivity } from "@/lib/activity";

const body = z.object({ recordId: z.string().min(1), accepted: z.unknown().optional() });

/** Records which human accepted (part of) an AI suggestion — the traceability half of spec §6. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const record = await prisma.aIRecord.findUnique({ where: { id: parsed.data.recordId } });
  if (!record || !(await getActor(record.projectId, user.id))) return Response.json({ error: "Not found." }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.aIRecord.update({
      where: { id: record.id },
      data: { acceptedById: user.id, acceptedAt: new Date(), accepted: (parsed.data.accepted ?? true) as never },
    });
    await recordActivity(tx, {
      projectId: record.projectId,
      actorId: user.id,
      type: "ai.accepted",
      entityType: "PROJECT",
      entityId: record.subjectId ?? record.projectId,
      summary: `${user.name} accepted an AI-suggested ${record.kind.replace("-", " ")}`,
      meta: { aiRecordId: record.id, kind: record.kind, ...(record.kind === "impact-suggest" || record.kind === "evaluation-draft" ? { crId: record.subjectId } : {}) },
    });
  });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
