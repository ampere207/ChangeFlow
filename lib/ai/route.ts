import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getActor, getCurrentUser, type SessionUser } from "@/lib/session";
import type { Actor } from "@/lib/core/permissions";
import { aiEnabled, rateLimiter } from "./client";
import { AI_HTTP_STATUS, AiError } from "./errors";

export interface AiHandlerResult<R> {
  kind: string;
  subjectId?: string;
  /** What was sent (logged in AIRecord for traceability). */
  input: Prisma.InputJsonValue;
  output: Prisma.InputJsonValue;
  response: R;
}

const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/**
 * POST handler for an AI feature: auth → membership → key configured → rate limit → handler →
 * AIRecord log. AI never changes project state here; it only returns a draft.
 */
export function aiRoute<S extends z.ZodType<{ projectId: string }>, R>(
  bodySchema: S,
  handler: (ctx: { input: z.infer<S>; user: SessionUser; actor: Actor; projectId: string }) => Promise<AiHandlerResult<R>>,
) {
  return async (req: Request) => {
    const user = await getCurrentUser();
    if (!user) return json({ error: "Please sign in again." }, 401);
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);
    const input = parsed.data;
    const actor = await getActor(input.projectId, user.id);
    if (!actor) return json({ error: "Not found." }, 404);
    if (!aiEnabled()) return json({ error: "AI features are off — set ANTHROPIC_API_KEY to enable them.", code: "DISABLED" }, 503);
    const slot = rateLimiter.take(user.id);
    if (!slot.allowed) {
      return json({ error: `You've used the AI assistant 20 times in 10 minutes. Try again in ${Math.ceil(slot.retryAfterSec / 60)} min.`, code: "RATE_LIMITED" }, 429, {
        "Retry-After": String(slot.retryAfterSec),
      });
    }
    try {
      const res = await handler({ input, user, actor, projectId: input.projectId });
      const record = await prisma.aIRecord.create({
        data: { projectId: input.projectId, kind: res.kind, subjectId: res.subjectId, input: res.input, output: res.output },
      });
      return json({ recordId: record.id, ...res.response });
    } catch (e) {
      if (e instanceof AiError) return json({ error: e.message, code: e.code }, AI_HTTP_STATUS[e.code]);
      console.error("[ai] unexpected error", e);
      return json({ error: "The AI assistant failed unexpectedly. Try again.", code: "UPSTREAM" }, 500);
    }
  };
}

export { AiError };
