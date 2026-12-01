"use client";

export type AiResult<T> = { ok: true; data: T & { recordId: string } } | { ok: false; error: string; code?: string };

/** POST to an /api/ai/* route. Errors come back as user-facing messages. */
export async function callAi<T>(path: string, body: unknown, signal?: AbortSignal): Promise<AiResult<T>> {
  try {
    const res = await fetch(`/api/ai/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error ?? "The AI assistant is unavailable right now.", code: json.code };
    return { ok: true, data: json };
  } catch (e) {
    if ((e as Error).name === "AbortError") return { ok: false, error: "aborted", code: "ABORTED" };
    return { ok: false, error: "Couldn't reach the AI assistant. Check your connection." };
  }
}

/** Record that a person accepted (part of) a suggestion. Best-effort. */
export function acceptAi(recordId: string, accepted?: unknown) {
  return fetch("/api/ai/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recordId, accepted }) }).catch(() => undefined);
}
