import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { AiError } from "./errors";
import { RateLimiter } from "./rate-limit";
import { runStructured, type StructuredRequest, type Transport } from "./run";

/** The app works fully without a key; AI features are then disabled (spec §2). */
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

/** One limiter per server process, shared by every AI route (routes can be separate module instances). */
const g = globalThis as unknown as { __cfAiRateLimiter?: RateLimiter };
export const rateLimiter = (g.__cfAiRateLimiter ??= new RateLimiter(20, 10 * 60_000));

let client: Anthropic | null = null;
function getClient() {
  // 30 s per attempt (spec §6); one SDK-level retry for 429/5xx/connection errors.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 1 });
  return client;
}

/**
 * Real transport: structured outputs (`output_config.format`) via `beta.messages.parse`.
 * Forced tool_choice is not used — current models reject it; structured outputs return
 * schema-constrained JSON directly. Server-side refusal fallback is on (`fallbacks: "default"`).
 */
const anthropicTransport: Transport = async <S extends z.ZodType>(req: StructuredRequest<S>) => {
  try {
    const res = await getClient().beta.messages.parse({
      model: aiModel(),
      max_tokens: req.maxTokens ?? 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: req.system,
      messages: [{ role: "user", content: req.user }],
      output_config: { effort: req.effort, format: betaZodOutputFormat(req.schema) },
    });
    return { parsed: res.parsed_output ?? null, stopReason: res.stop_reason, model: res.model };
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new AiError("TIMEOUT", "The AI assistant took too long (30 s). Try again.");
    if (e instanceof Anthropic.RateLimitError) throw new AiError("RATE_LIMITED", "The AI service is busy. Try again in a minute.");
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("DISABLED", "The configured ANTHROPIC_API_KEY was rejected.");
    if (e instanceof Anthropic.APIError) throw new AiError("UPSTREAM", `The AI service returned an error (${e.status ?? "network"}).`);
    // The parse helper throws when the JSON doesn't match the schema; let runStructured retry it.
    return { parsed: null, stopReason: "invalid", model: aiModel() };
  }
};

export function generate<S extends z.ZodType>(req: StructuredRequest<S>) {
  if (!aiEnabled()) throw new AiError("DISABLED", "AI features are off — set ANTHROPIC_API_KEY to enable them.");
  return runStructured(anthropicTransport, req);
}
