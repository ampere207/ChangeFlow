import { z } from "zod";
import { prisma } from "@/lib/db";
import { aiRoute, AiError } from "@/lib/ai/route";
import { generate } from "@/lib/ai/client";
import { releaseNotesPrompt } from "@/lib/ai/prompts";
import { releaseNotesSchema } from "@/lib/ai/schemas";
import { sanitizeReleaseNotes } from "@/lib/ai/postprocess";
import { formatCrNumber } from "@/lib/core/types";

export const POST = aiRoute(z.object({ projectId: z.string().min(1), baselineId: z.string().min(1) }), async ({ input, projectId }) => {
  const all = await prisma.baseline.findMany({ where: { projectId }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, createdAt: true } });
  const i = all.findIndex((b) => b.id === input.baselineId);
  if (i < 0) throw new AiError("NOT_FOUND", "Baseline not found.");
  const baseline = all[i]!;
  const previous = i > 0 ? all[i - 1]! : null;
  const crs = await prisma.changeRequest.findMany({
    where: { projectId, status: "CLOSED", closedAt: { ...(previous ? { gt: previous.createdAt } : {}), lte: baseline.createdAt } },
    include: { evaluation: { select: { impactSummary: true, affectedSciIds: true } } },
    orderBy: { closedAt: "asc" },
  });
  if (crs.length === 0) throw new AiError("NO_INPUT", "No change requests were closed for this baseline, so there is nothing to write about.");
  const keys = new Map((await prisma.sci.findMany({ where: { projectId }, select: { id: true, key: true } })).map((s) => [s.id, s.key]));
  const changes = crs.map((c) => ({
    key: formatCrNumber(c.number),
    title: c.title,
    type: c.type,
    summary: c.evaluation?.impactSummary || c.description,
    affected: (c.evaluation?.affectedSciIds ?? c.relatedSciIds).map((id) => keys.get(id) ?? "?"),
  }));
  const prompt = releaseNotesPrompt({ baseline: baseline.name, previous: previous?.name ?? null, changes });
  const { data, model } = await generate({ ...prompt, schema: releaseNotesSchema, effort: "low" });
  const notes = sanitizeReleaseNotes(data);
  return { kind: "release-notes", subjectId: baseline.id, input: { baselineId: baseline.id, crs: changes.map((c) => c.key) }, output: notes, response: { model, notes } };
});
