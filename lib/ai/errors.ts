export type AiErrorCode = "DISABLED" | "RATE_LIMITED" | "INVALID_OUTPUT" | "REFUSED" | "TIMEOUT" | "UPSTREAM" | "FORBIDDEN" | "NOT_FOUND" | "NO_INPUT";

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
    public readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export const AI_HTTP_STATUS: Record<AiErrorCode, number> = {
  DISABLED: 503,
  RATE_LIMITED: 429,
  INVALID_OUTPUT: 502,
  REFUSED: 422,
  TIMEOUT: 504,
  UPSTREAM: 502,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  NO_INPUT: 422,
};
