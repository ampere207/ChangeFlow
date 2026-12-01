import { describe, expect, it } from "vitest";
import { z } from "zod";
import { runStructured, type Transport, type TransportResult } from "../run";
import { RateLimiter } from "../rate-limit";
import { AiError } from "../errors";

const schema = z.object({ summary: z.string(), keyChanges: z.array(z.string()) });
const req = { system: "s", user: "u", schema, effort: "low" as const };
const fake = (...answers: TransportResult[]) => {
  const calls: string[] = [];
  const t: Transport = async (r) => {
    calls.push(r.user);
    return answers.shift()!;
  };
  return { t, calls };
};
const ok = (parsed: unknown): TransportResult => ({ parsed, stopReason: "end_turn", model: "m" });

describe("runStructured", () => {
  it("returns validated data on the first try", async () => {
    const { t, calls } = fake(ok({ summary: "x", keyChanges: ["a"] }));
    await expect(runStructured(t, req)).resolves.toEqual({ data: { summary: "x", keyChanges: ["a"] }, model: "m", attempts: 1 });
    expect(calls).toHaveLength(1);
  });
  it("retries once on invalid output, telling the model what was wrong", async () => {
    const { t, calls } = fake(ok({ summary: 3 }), ok({ summary: "y", keyChanges: [] }));
    const res = await runStructured(t, req);
    expect(res.attempts).toBe(2);
    expect(calls[1]).toMatch(/did not match the required JSON schema/);
  });
  it("gives up after two invalid answers", async () => {
    const { t } = fake(ok(null), { parsed: null, stopReason: "max_tokens", model: "m" });
    await expect(runStructured(t, req)).rejects.toMatchObject({ code: "INVALID_OUTPUT" });
  });
  it("surfaces a refusal without retrying", async () => {
    const { t, calls } = fake({ parsed: null, stopReason: "refusal", model: "m" });
    await expect(runStructured(t, req)).rejects.toBeInstanceOf(AiError);
    expect(calls).toHaveLength(1);
  });
});

describe("RateLimiter", () => {
  it("allows 20 calls per 10 minutes per user", () => {
    const rl = new RateLimiter(20, 600_000);
    for (let i = 0; i < 20; i++) expect(rl.take("u", 1000 + i).allowed).toBe(true);
    const blocked = rl.take("u", 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(599);
    expect(rl.take("other", 2000).allowed).toBe(true);
    expect(rl.take("u", 1000 + 600_000).allowed).toBe(true); // first hit expired
  });
});
