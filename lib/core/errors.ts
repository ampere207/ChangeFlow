/** Typed domain errors raised by core logic and server actions; mapped to user-facing results by the action wrapper. */
export type DomainErrorCode =
  | "INVALID_TRANSITION"
  | "VALIDATION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "LOCKED"
  | "CYCLE";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
