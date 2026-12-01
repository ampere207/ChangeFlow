"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion } from "motion/react";
import { Check, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MOTION } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";
import { AiBadge } from "./ai-badge";
import { AiButton } from "./ai-button";
import { AiShimmer } from "./ai-shimmer";
import { acceptAi, callAi } from "./call";

export interface ImpactSuggestion {
  sciId: string;
  sciKey: string;
  confidence: "high" | "medium" | "low";
  reason: string;
  inGraph: boolean;
}
export interface ImpactRecord {
  recordId: string;
  suggestions: ImpactSuggestion[];
  /** Keys the evaluator accepted earlier (null = not reviewed yet). */
  accepted: string[] | null;
}

const CONF_CLS = { high: "text-ai-ink", medium: "text-ai-ink/80", low: "text-muted-foreground" } as const;

/**
 * AI impact suggestions on the CR Impact tab (spec §6.1). Suggestions stay drafts: the evaluator
 * accepts or rejects each, and accepted items are pre-checked in the change report.
 */
export function AiImpactPanel({ projectId, crId, canDecide, initial }: { projectId: string; crId: string; canDecide: boolean; initial: ImpactRecord | null }) {
  const router = useRouter();
  const [record, setRecord] = useState<ImpactRecord | null>(initial);
  const [choice, setChoice] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((initial?.suggestions ?? []).map((s) => [s.sciKey, initial?.accepted ? initial.accepted.includes(s.sciKey) : true])),
  );
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(initial?.accepted !== null && initial !== null);

  const run = async () => {
    setLoading(true);
    const res = await callAi<{ suggestions: ImpactSuggestion[]; missedByGraph: string[] }>("impact-suggest", { projectId, crId });
    setLoading(false);
    if (!res.ok) return void toast.error(res.error);
    setRecord({ recordId: res.data.recordId, suggestions: res.data.suggestions, accepted: null });
    setChoice(Object.fromEntries(res.data.suggestions.map((s) => [s.sciKey, true])));
    setSaved(false);
    if (res.data.suggestions.length === 0) toast.info("The assistant found nothing beyond the dependency graph.");
  };
  const save = async () => {
    if (!record) return;
    const accepted = record.suggestions.filter((s) => choice[s.sciKey]).map((s) => s.sciKey);
    await acceptAi(record.recordId, accepted);
    setSaved(true);
    toast.success(`${accepted.length} AI suggestion${accepted.length === 1 ? "" : "s"} kept — they're pre-ticked in the change report.`);
    router.refresh();
  };

  return (
    <aside className="h-fit space-y-3 rounded-xl border border-ai/40 bg-ai/5 p-4" aria-label="AI impact suggestions">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-h3 text-ai-ink">
          <Sparkles className="size-4" aria-hidden="true" /> AI impact suggestions
        </h2>
      </div>
      <p className="text-small text-muted-foreground">Finds items the dependency graph can&apos;t see — like the user manual or test plan. Suggestions are drafts until the evaluator keeps them.</p>
      <AiButton onClick={run} loading={loading} size="sm">
        {record ? "Suggest again" : "Suggest affected items"}
      </AiButton>
      {loading && <AiShimmer lines={4} />}
      {record && !loading && (
        <ul className="space-y-2">
          <AnimatePresence>
            {record.suggestions.map((s, i) => {
              const on = choice[s.sciKey] ?? true;
              return (
                <motion.li
                  key={s.sciKey}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: on ? 1 : 0.55, x: 0 }}
                  transition={{ delay: i * MOTION.stagger * 2, duration: 0.25 }}
                  className="rounded-lg border border-border bg-background p-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/p/${projectId}/items/${s.sciId}`} className="font-mono text-small hover:text-primary-ink">
                      {s.sciKey}
                    </Link>
                    <span className={cn("text-[11px] font-medium", CONF_CLS[s.confidence])}>{s.confidence} confidence</span>
                    {!s.inGraph && <span className="rounded-full bg-warning/15 px-1.5 text-[10px] text-warning-ink">missed by graph</span>}
                    {canDecide && (
                      <span className="ml-auto flex gap-1">
                        <Button size="icon-xs" variant={on ? "secondary" : "ghost"} aria-pressed={on} aria-label={`Keep ${s.sciKey}`} onClick={() => (setChoice({ ...choice, [s.sciKey]: true }), setSaved(false))}>
                          <Check />
                        </Button>
                        <Button size="icon-xs" variant={!on ? "secondary" : "ghost"} aria-pressed={!on} aria-label={`Reject ${s.sciKey}`} onClick={() => (setChoice({ ...choice, [s.sciKey]: false }), setSaved(false))}>
                          <X />
                        </Button>
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-small">{s.reason}</p>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      {record && !loading && record.suggestions.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <AiBadge />
          {canDecide ? (
            <Button size="sm" onClick={save} disabled={saved}>
              {saved ? "Saved" : "Keep selected"}
            </Button>
          ) : (
            <span className="text-[11px] text-muted-foreground">The evaluator decides which to keep.</span>
          )}
        </div>
      )}
    </aside>
  );
}
