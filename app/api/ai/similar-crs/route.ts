import { z } from "zod";
import { prisma } from "@/lib/db";
import { aiRoute, type AiHandlerResult } from "@/lib/ai/route";
import { generate } from "@/lib/ai/client";
import { similarCrsPrompt } from "@/lib/ai/prompts";
import { similarCrsSchema } from "@/lib/ai/schemas";
import { sanitizeSimilar } from "@/lib/ai/postprocess";
import { formatCrNumber, type CrStatus } from "@/lib/core/types";

type Match = { id: string; number: number; title: string; status: CrStatus; reason: string };

export const POST = aiRoute(
  z.object({ projectId: z.string().min(1), title: z.string().trim().min(5).max(300), description: z.string().max(5000).default("") }),
  async ({ input, projectId }): Promise<AiHandlerResult<{ model?: string; matches: Match[] }>> => {
    const open = await prisma.changeRequest.findMany({
      where: { projectId, status: { notIn: ["CLOSED", "REJECTED", "WITHDRAWN"] } },
      select: { id: true, number: true, title: true, description: true, status: true },
      orderBy: { number: "desc" },
      take: 100,
    });
    if (open.length === 0) return { kind: "similar-crs", input: { title: input.title }, output: { matches: [] }, response: { matches: [] } };
    const prompt = similarCrsPrompt({ title: input.title, description: input.description, open: open.map((c) => ({ number: c.number, key: formatCrNumber(c.number), title: c.title, description: c.description })) });
    const { data, model } = await generate({ ...prompt, schema: similarCrsSchema, effort: "low", maxTokens: 2000 });
    const matches = sanitizeSimilar(data, open.map((c) => c.number)).map((m) => {
      const cr = open.find((c) => c.number === m.crNumber)!;
      return { id: cr.id, number: cr.number, title: cr.title, status: cr.status, reason: m.reason };
    });
    return { kind: "similar-crs", input: { title: input.title }, output: { matches }, response: { model, matches } };
  },
);
