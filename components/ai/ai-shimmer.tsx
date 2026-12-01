/** Loading skeleton for AI drafts (spec §6: shimmer while loading). */
export function AiShimmer({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="The AI assistant is drafting…">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="cf-shimmer h-3.5" style={{ width: `${92 - i * 14}%` }} />
      ))}
      <span className="sr-only">The AI assistant is drafting…</span>
    </div>
  );
}
