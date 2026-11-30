"use client";

import { motion } from "motion/react";
import { Ban, Clock, X } from "lucide-react";
import type { CrStatus } from "@/lib/core/types";
import { LIFECYCLE } from "@/lib/core/workflow";
import { CR_STATUS_META } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

/** Horizontal lifecycle stepper (spec §5.4/§9): the line fills to the current step and finished steps draw a check. */
export function LifecycleStepper({ status, reached }: { status: CrStatus; reached: number }) {
  const off = status === "REJECTED" || status === "WITHDRAWN" || status === "DEFERRED";
  const current = off ? reached : Math.max(LIFECYCLE.indexOf(status), 0);
  const pct = (current / (LIFECYCLE.length - 1)) * 100;
  const closed = status === "CLOSED";
  return (
    <div className="cf-card px-5 pt-4 pb-3" role="group" aria-label={`Lifecycle: ${CR_STATUS_META[status].label}`}>
      <div className="relative">
        <div className="absolute top-3 right-3 left-3 h-0.5 bg-border" aria-hidden="true" />
        <motion.div
          className="absolute top-3 left-3 h-0.5"
          style={{ background: off ? CR_STATUS_META[status].color : "var(--cf-primary)" }}
          initial={{ width: 0 }}
          animate={{ width: `calc((100% - 1.5rem) * ${pct / 100})` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden="true"
        />
        <ol className="relative flex justify-between">
          {LIFECYCLE.map((s, i) => {
            const done = i < current || (closed && i === current);
            const here = i === current && !closed;
            const meta = CR_STATUS_META[s];
            return (
              <li key={s} className="flex w-0 flex-1 flex-col items-center gap-1.5 first:items-start last:items-end" aria-current={here ? "step" : undefined}>
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: i * 0.05, type: "spring", stiffness: 500, damping: 30 }}
                  className={cn(
                    "relative flex size-6 items-center justify-center rounded-full border-2 bg-background",
                    done && "border-primary bg-primary",
                    here && !off && "border-primary",
                    !done && !here && "border-border",
                  )}
                  style={here && off ? { borderColor: CR_STATUS_META[status].color, background: CR_STATUS_META[status].color } : undefined}
                >
                  {done && (
                    <svg viewBox="0 0 16 16" className="size-3.5 text-primary-foreground" aria-hidden="true">
                      <motion.path
                        d="M3.5 8.5 L6.5 11.5 L12.5 4.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ delay: 0.25 + i * 0.06, duration: 0.3 }}
                      />
                    </svg>
                  )}
                  {here && !off && <span className="size-2 rounded-full bg-primary" />}
                  {here && status === "REJECTED" && <X className="size-3.5 text-white" aria-hidden="true" />}
                  {here && status === "WITHDRAWN" && <Ban className="size-3 text-white" aria-hidden="true" />}
                  {here && status === "DEFERRED" && <Clock className="size-3 text-white" aria-hidden="true" />}
                </motion.span>
                <span className={cn("hidden text-center text-[11px] leading-tight md:block", done || here ? "text-foreground" : "text-muted-foreground")}>
                  {here && off ? CR_STATUS_META[status].label : meta.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
