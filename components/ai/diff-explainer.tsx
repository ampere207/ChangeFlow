"use client";

import { useState } from "react";
import { toast } from "sonner";
import { motion } from "motion/react";
import { ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DiffSummary } from "@/lib/ai/schemas";
import { MOTION } from "@/lib/design/tokens";
import { AiBadge } from "./ai-badge";
import { AiButton } from "./ai-button";
import { AiShimmer } from "./ai-shimmer";
import { acceptAi, callAi } from "./call";

/** "Explain this diff" (spec §6.4): shown above the diff viewer and offered to reviewers. */
export function DiffExplainer({ projectId, fromVersionId, toVersionId, compact = false }: { projectId: string; fromVersionId: string; toVersionId: string; compact?: boolean }) {
  const [result, setResult] = useState<{ recordId: string; summary: DiffSummary } | null>(null);
  const [loading, setLoading] = useState(false);
  const [kept, setKept] = useState(false);
  const run = async () => {
    setLoading(true);
    const res = await callAi<{ summary: DiffSummary }>("diff-summary", { projectId, fromVersionId, toVersionId });
    setLoading(false);
    if (!res.ok) return void toast.error(res.error);
    setResult({ recordId: res.data.recordId, summary: res.data.summary });
    setKept(false);
  };

  if (!result && !loading) {
    return (
      <AiButton onClick={run} size="sm">
        Explain this diff
      </AiButton>
    );
  }
  return (
    <section className="space-y-2 rounded-xl border border-ai/40 bg-ai/5 p-4" aria-label="AI diff explanation" aria-live="polite">
      <div className="flex items-center gap-2">
        <AiBadge label="AI explanation" />
        {result && (
          <div className="ml-auto flex gap-1">
            <Button size="xs" variant="ghost" disabled={kept} onClick={() => (void acceptAi(result.recordId, { helpful: true }), setKept(true))}>
              <ThumbsUp /> {kept ? "Marked helpful" : "Helpful"}
            </Button>
            <AiButton size="sm" onClick={run} loading={loading}>
              Again
            </AiButton>
          </div>
        )}
      </div>
      {loading ? (
        <AiShimmer lines={compact ? 2 : 4} />
      ) : (
        result && (
          <>
            <p>{result.summary.summary}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <h3 className="text-small font-medium text-muted-foreground">Key changes</h3>
                <ul className="list-disc space-y-0.5 pl-5 text-small">
                  {result.summary.keyChanges.map((k, i) => (
                    <motion.li key={k} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * MOTION.stagger * 2 }}>
                      {k}
                    </motion.li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-small font-medium text-muted-foreground">Possible side effects to check</h3>
                {result.summary.possibleSideEffects.length === 0 ? (
                  <p className="text-small text-muted-foreground">None spotted.</p>
                ) : (
                  <ul className="list-disc space-y-0.5 pl-5 text-small">
                    {result.summary.possibleSideEffects.map((k, i) => (
                      <motion.li key={k} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * MOTION.stagger * 2 }}>
                        {k}
                      </motion.li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )
      )}
    </section>
  );
}
