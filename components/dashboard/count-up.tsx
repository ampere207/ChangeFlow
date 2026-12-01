"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { MOTION } from "@/lib/design/tokens";

/** KPI count-up, 400ms (spec §9). */
export function CountUp({ value, decimals = 0, suffix = "" }: { value: number; decimals?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fmt = (v: number) => `${v.toFixed(decimals)}${suffix}`;
    if (reduce) {
      el.textContent = fmt(value);
      return;
    }
    const c = animate(0, value, { duration: MOTION.countUpMs / 1000, ease: "easeOut", onUpdate: (v) => (el.textContent = fmt(v)) });
    return () => c.stop();
  }, [value, decimals, suffix, reduce]);
  return (
    <span ref={ref} className="tabular">
      {`${value.toFixed(decimals)}${suffix}`}
    </span>
  );
}
