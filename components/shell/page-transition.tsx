"use client";

import { motion } from "motion/react";
import { MOTION } from "@/lib/design/tokens";

/** Page transition: fade + 6px rise, 220ms (spec §9). Reduced motion is handled by <MotionConfig>. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: MOTION.pageTransition.rise }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION.pageTransition.duration, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
