import { z } from "zod";
import { prisma } from "@/lib/db";
import { aiRoute, AiError } from "@/lib/ai/route";
import { generate } from "@/lib/ai/client";
import { evaluationDraftPrompt } from "@/lib/ai/prompts";
import { evaluationDraftSchema } from "@/lib/ai/schemas";
import { sanitizeEvaluation } from "@/lib/ai/postprocess";
import { formatCrNumber } from "@/lib/core/types";

export const POST = aiRoute(
  z.object({ projectId: z.string().min(1), crId: z.string().min(1), affectedSciIds: z.array(z.string()).min(1).max(15) }),
  async ({ input, projectId, actor }) => {
    if (!actor.roles.some((r) => r === "DEVELOPER" || r === "ADMIN")) throw new AiError("FORBIDDEN", "Only developers draft change reports.");
    const cr = await prisma.changeRequest.findFirst({ where: { id: input.crId, projectId } });
    if (!cr) throw new AiError("NOT_FOUND", "Change request not found.");
    const scis = await prisma.sci.findMany({
      where: { projectId, id: { in: input.affectedSciIds } },
      select: { key: true, name: true, type: true, description: true, currentVersion: { select: { version: true, content: true } } },
    });
    const prompt = evaluationDraftPrompt({
      cr: { key: formatCrNumber(cr.number), title: cr.title, description: cr.description, reason: cr.reason, type: cr.type },
      affected: scis.map((s) => ({ key: s.key, name: s.name, type: s.type, description: s.description, version: s.currentVersion?.version ?? "?", content: s.currentVersion?.content ?? "" })),
    });
    const { data, model } = await generate({ ...prompt, schema: evaluationDraftSchema, effort: "medium" });
    const draft = sanitizeEvaluation(data);
    return { kind: "evaluation-draft", subjectId: cr.id, input: { crId: cr.id, affected: scis.map((s) => s.key) }, output: draft, response: { model, draft } };
  },
);
