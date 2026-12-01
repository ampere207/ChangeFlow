/**
 * Structured AI call with Zod validation and one retry on invalid output (spec §6).
 * The transport is injected so this file stays free of the SDK and is unit-testable.
 */
import type { z } from "zod";
import { AiError } from "./errors";

export type Effort = "low" | "medium" | "high";

export interface StructuredRequest<S extends z.ZodType> {
  system: string;
  user: string;
  schema: S;
  effort: Effort;
  maxTokens?: number;
}

/** What the transport returns: the raw parsed JSON (or null) and why the model stopped. */
export interface TransportResult {
  parsed: unknown;
  stopReason: string | null;
  model: string;
}

export type Transport = <S extends z.ZodType>(req: StructuredRequest<S>) => Promise<TransportResult>;

export async function runStructured<S extends z.ZodType>(transport: Transport, req: StructuredRequest<S>): Promise<{ data: z.infer<S>; model: string; attempts: number }> {
  let lastIssue = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await transport(
      attempt === 1
        ? req
        : { ...req, user: `${req.user}\n\nYour previous answer did not match the required JSON schema (${lastIssue}). Answer again, strictly following the schema.` },
    );
    if (res.stopReason === "refusal") throw new AiError("REFUSED", "The AI assistant declined this request. You can fill it in by hand.");
    const check = req.schema.safeParse(res.parsed);
    if (check.success) return { data: check.data, model: res.model, attempts: attempt };
    lastIssue = res.stopReason === "max_tokens" ? "the answer was cut off" : (check.error.issues[0]?.message ?? "invalid JSON");
  }
  throw new AiError("INVALID_OUTPUT", "The AI assistant returned an unusable answer twice. Try again or fill it in by hand.");
}
