"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useShell } from "@/components/shell/app-shell";
import { CrStatusChip } from "@/components/common/status-chip";
import { formatCrNumber, type CrStatus } from "@/lib/core/types";
import { MOTION } from "@/lib/design/tokens";
import { AiBadge } from "./ai-badge";
import { AiShimmer } from "./ai-shimmer";
import { acceptAi, callAi } from "./call";

interface Match {
  id: string;
  number: number;
  title: string;
  status: CrStatus;
  reason: string;
}

/**
 * Duplicate-CR check (spec §6.5): after the requester pauses typing, look for open CRs that ask for
 * the same thing. Only suggestions — the requester decides whether to link instead of submitting.
 */
export function DuplicateCheck({ projectId, title, description }: { projectId: string; title: string; description: string }) {
  const { aiEnabled } = useShell();
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const lastQuery = useRef("");

  useEffect(() => {
    if (!aiEnabled || dismissed) return;
    const t = title.trim();
    const d = description.trim();
    if (t.length < 10 && d.length < 30) return;
    const query = `${t}\n${d}`;
    if (query === lastQuery.current) return; // unchanged text → no new call
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      lastQuery.current = query;
      const res = await callAi<{ matches: Match[] }>("similar-crs", { projectId, title: t.length >= 5 ? t : d.slice(0, 120), description: d }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setLoading(false);
      if (res.ok) {
        setMatches(res.data.matches);
        setRecordId(res.data.recordId);
      }
    }, 1200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [aiEnabled, dismissed, projectId, title, description]);

  if (!aiEnabled || dismissed || (!loading && (!matches || matches.length === 0))) return null;
  return (
    <section className="space-y-2 rounded-xl border border-ai/40 bg-ai/5 p-4" aria-label="Possible duplicate change requests" aria-live="polite">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-ai-ink" aria-hidden="true" />
        <h2 className="font-medium text-ai-ink">Is this already requested?</h2>
        <AiBadge className="ml-1" />
        <Button size="icon-xs" variant="ghost" className="ml-auto" onClick={() => setDismissed(true)} aria-label="Dismiss duplicate check">
          <X />
        </Button>
      </div>
      {loading ? (
        <AiShimmer lines={2} />
      ) : (
        <ul className="space-y-2">
          <AnimatePresence>
            {matches!.map((m, i) => (
              <motion.li key={m.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * MOTION.stagger * 2 }} className="rounded-lg border border-border bg-background p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{formatCrNumber(m.number)}</span>
                  <span className="min-w-0 flex-1 truncate">{m.title}</span>
                  <CrStatusChip status={m.status} />
                </div>
                <p className="mt-1 text-small text-muted-foreground">{m.reason}</p>
                <Link
                  href={`/p/${projectId}/changes/${m.id}`}
                  target="_blank"
                  onClick={() => recordId && void acceptAi(recordId, { opened: m.number })}
                  className="mt-1 inline-flex items-center gap-1 text-small text-primary-ink hover:underline"
                >
                  Open {formatCrNumber(m.number)} and comment there instead <ExternalLink className="size-3" />
                </Link>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {!loading && <p className="text-[11px] text-muted-foreground">Not the same? Dismiss this and submit as usual.</p>}
    </section>
  );
}
