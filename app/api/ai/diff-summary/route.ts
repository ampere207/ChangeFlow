import { z } from "zod";
import { createTwoFilesPatch } from "diff";
import { prisma } from "@/lib/db";
import { aiRoute, AiError } from "@/lib/ai/route";
import { generate } from "@/lib/ai/client";
import { diffSummaryPrompt } from "@/lib/ai/prompts";
import { diffSummarySchema } from "@/lib/ai/schemas";

export const POST = aiRoute(
  z.object({ projectId: z.string().min(1), fromVersionId: z.string().min(1), toVersionId: z.string().min(1) }),
  async ({ input, projectId }) => {
    const versions = await prisma.sciVersion.findMany({
      where: { id: { in: [input.fromVersionId, input.toVersionId] }, sci: { projectId } },
      include: { sci: { select: { id: true, key: true, name: true, type: true } } },
    });
    const from = versions.find((v) => v.id === input.fromVersionId);
    const to = versions.find((v) => v.id === input.toVersionId);
    if (!from || !to || from.sciId !== to.sciId) throw new AiError("NOT_FOUND", "Those versions can't be compared.");
    const patch = createTwoFilesPatch(`v${from.version}`, `v${to.version}`, from.content, to.content, "", "", { context: 3 });
    const prompt = diffSummaryPrompt({ sciKey: to.sci.key, sciName: to.sci.name, sciType: to.sci.type, from: from.version, to: to.version, diff: patch });
    const { data, model } = await generate({ ...prompt, schema: diffSummarySchema, effort: "low" });
    return { kind: "diff-summary", subjectId: to.sci.id, input: { from: from.id, to: to.id }, output: data, response: { model, summary: data } };
  },
);
