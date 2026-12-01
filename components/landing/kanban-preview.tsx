"use client";

import { useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";

const COLS = [
  { label: "Pending decision", color: "#F59E0B", cards: [["CR-014", "Add waitlist when an event is full", "#F59E0B"]] },
  { label: "In progress", color: "#6366F1", cards: [["CR-019", "Fix reminder time zone bug", "#F59E0B"], ["CR-018", "Rate-limit login attempts", "#F59E0B"]] },
  { label: "Audit", color: "#14B8A6", cards: [["CR-012", "Update payment gateway SDK", "#F59E0B"]] },
] as const;

/** Floating board preview with a gentle parallax tilt that follows the pointer (spec §9). */
export function KanbanPreview() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), { stiffness: 120, damping: 18 });
  return (
    <div
      ref={ref}
      className="[perspective:1200px]"
      onPointerMove={(e) => {
        if (reduce || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => (mx.set(0), my.set(0))}
      aria-hidden="true"
    >
      <motion.div
        style={{ rotateX: reduce ? 0 : rx, rotateY: reduce ? 0 : ry }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: reduce ? 0 : [0, -8, 0] }}
        transition={{ opacity: { duration: 0.6, delay: 0.5 }, y: reduce ? { duration: 0 } : { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
        className="cf-card grid grid-cols-3 gap-2 p-3 shadow-2xl"
      >
        {COLS.map((c) => (
          <div key={c.label} className="space-y-2 rounded-lg bg-surface-2/60 p-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <span className="size-2 rounded-full" style={{ background: c.color }} />
              {c.label}
            </div>
            {c.cards.map(([key, title, prio]) => (
              <div key={key} className="rounded-md border border-border bg-card p-2 text-left" style={{ borderLeft: `3px solid ${prio}` }}>
                <div className="font-mono text-[10px] font-semibold">{key}</div>
                <div className="text-[11px] leading-snug text-muted-foreground">{title}</div>
              </div>
            ))}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
