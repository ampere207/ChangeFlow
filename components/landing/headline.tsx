"use client";

import { motion } from "motion/react";

/** Headline words fade up one by one; "accounted for." carries the brand gradient (spec §9). */
export function Headline() {
  const words = ["Every", "change,", "approved", "and"];
  return (
    <h1 className="text-[2.5rem] leading-[1.1] font-bold sm:text-display">
      {words.map((w, i) => (
        <motion.span key={w} className="mr-[0.25em] inline-block" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08, duration: 0.45 }}>
          {w}
        </motion.span>
      ))}
      <motion.span
        className="cf-gradient-text inline-block"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45, duration: 0.5 }}
      >
        accounted for.
      </motion.span>
    </h1>
  );
}
