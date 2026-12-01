/** In-memory sliding-window rate limiter (spec §6: 20 AI calls per 10 minutes per user). */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly limit = 20,
    private readonly windowMs = 10 * 60_000,
  ) {}

  /** Records a hit and returns whether it is allowed, plus seconds until the next slot frees up. */
  take(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSec: Math.ceil((recent[0]! + this.windowMs - now) / 1000), remaining: 0 };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSec: 0, remaining: this.limit - recent.length };
  }
}
