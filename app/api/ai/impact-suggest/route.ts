import { z } from "zod";
import { prisma } from "@/lib/db";
import { aiRoute, AiError } from "@/lib/ai/route";
import { generate } from "@/lib/ai/client";
import { impactSuggestPrompt } from "@/lib/ai/prompts";
import { impactSuggestSchema } from "@/lib/ai/schemas";
import { sanitizeImpact } from "@/lib/ai/postprocess";
import { analyzeImpact } from "@/lib/core/impact";
import { formatCrNumber } from "@/lib/core/types";
import { getGraph } from "@/lib/queries/scis";

export const POST = aiRoute(z.object({ projectId: z.string().min(1), crId: z.string().min(1) }), async ({ input, projectId }) => {
  const cr = await prisma.changeRequest.findFirst({ where: { id: input.crId, projectId } });
  if (!cr) throw new AiError("NOT_FOUND", "Change request not found.");
  const [graph, scis] = await Promise.all([getGraph(projectId), prisma.sci.findMany({ where: { projectId }, select: { id: true, key: true, name: true, type: true, description: true } })]);
  const keyOf = new Map(graph.nodes.map((n) => [n.id, n.key]));
  const impact = analyzeImpact(graph.edges.map((e) => ({ from: e.from, to: e.to })), cr.relatedSciIds);
  const graphImpact = impact.impacted.map((i) => ({ key: keyOf.get(i.id)!, level: i.level }));
  const related = cr.relatedSciIds.map((id) => keyOf.get(id)!).filter(Boolean);

  const prompt = impactSuggestPrompt({
    cr: { key: formatCrNumber(cr.number), title: cr.title, description: cr.description, reason: cr.reason, type: cr.type },
    scis: scis.map((s) => ({ key: s.key, name: s.name, type: s.type, description: s.description })),
    edges: graph.edges.map((e) => ({ from: keyOf.get(e.from)!, to: keyOf.get(e.to)!, type: e.type })),
    graphImpact,
    related,
  });
  const { data, model } = await generate({ ...prompt, schema: impactSuggestSchema, effort: "medium" });
  const clean = sanitizeImpact(data, scis.map((s) => s.key), graphImpact.map((g) => g.key), related);
  const idByKey = new Map(scis.map((s) => [s.key, s.id]));
  const response = { model, suggestions: clean.suggestions.map((s) => ({ ...s, sciId: idByKey.get(s.sciKey)! })), missedByGraph: clean.missedByGraph };
  return { kind: "impact-suggest", subjectId: cr.id, input: { crId: cr.id, related, graphImpact }, output: response, response };
});
