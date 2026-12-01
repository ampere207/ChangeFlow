"use client";

import { motion } from "motion/react";

const STEPS = [
  ["Register SCIs", "identification"],
  ["Baseline", "freeze reviewed items"],
  ["Change request", "anyone can ask"],
  ["Impact analysis", "graph + AI"],
  ["Evaluate", "change report"],
  ["CCA decision", "approve · reject · defer"],
  ["ECO", "assign the work"],
  ["Check-out", "lock the item"],
  ["Change", "edit a working copy"],
  ["Review", "technical review"],
  ["Check-in", "new version"],
  ["Audit", "did we do it right?"],
  ["Close", "back to baselined"],
  ["Release", "new baseline"],
  ["Status report", "who, what, when, why"],
] as const;

/** The SCM process (Pressman, Unit 5) as an animated flow — steps light up as it scrolls into view. */
export function ProcessFlow() {
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label="The software configuration management process in ChangeFlow">
      {STEPS.map(([title, hint], i) => (
        <motion.li
          key={title}
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ delay: i * 0.07, duration: 0.35 }}
          className="cf-card relative p-3"
        >
          <span className="font-mono text-[11px] text-primary-ink tabular">{String(i + 1).padStart(2, "0")}</span>
          <p className="font-heading font-semibold">{title}</p>
          <p className="text-small text-muted-foreground">{hint}</p>
          {i < STEPS.length - 1 && (
            <motion.span
              className="absolute top-1/2 -right-2.5 hidden h-0.5 w-2 bg-primary lg:block"
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.07 + 0.2 }}
              style={{ originX: 0 }}
              aria-hidden="true"
            />
          )}
        </motion.li>
      ))}
    </ol>
  );
}
