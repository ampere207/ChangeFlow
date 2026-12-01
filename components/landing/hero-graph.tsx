"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CC_DEPENDENCIES, CC_SCIS } from "@/lib/core/fixtures/campusconnect";
import { analyzeImpact } from "@/lib/core/impact";
import { SCI_TYPE_META } from "@/lib/design/tokens";

/** Static layout of the CampusConnect graph (levels top → bottom), used as the hero background. */
const POS: Record<string, [number, number]> = {
  SRS: [480, 60],
  Architecture: [330, 150],
  "User manual": [700, 150],
  "DB schema": [180, 250],
  Auth: [420, 250],
  Event: [610, 250],
  Registration: [430, 350],
  Payment: [270, 450],
  Notification: [610, 450],
  "Test plan": [470, 540],
};
const impact = analyzeImpact(CC_DEPENDENCIES, ["SRS"]);
const LEVEL = new Map(impact.impacted.map((i) => [i.id, i.level]));
const PATH_EDGES = new Set(impact.impacted.map((i) => `${i.path.at(-2)}>${i.id}`));

/** Decorative: a change to the SRS ripples level by level through the dependency graph. */
export function HeroGraph() {
  const reduce = useReducedMotion();
  const [lit, setLit] = useState(-1); // same on server and client; reduced motion jumps to the end after mount
  useEffect(() => {
    if (reduce) {
      setLit(impact.maxLevel);
      return;
    }
    let level = -1;
    const id = setInterval(() => {
      level = level >= impact.maxLevel + 6 ? -1 : level + 1;
      setLit(level);
    }, 450);
    return () => clearInterval(id);
  }, [reduce]);

  return (
    <svg viewBox="0 0 880 600" className="h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {CC_DEPENDENCIES.map((e) => {
        const [x1, y1] = POS[e.to]!;
        const [x2, y2] = POS[e.from]!;
        const on = lit >= (LEVEL.get(e.from) ?? 99) && PATH_EDGES.has(`${e.to}>${e.from}`);
        return (
          <motion.path
            key={`${e.from}-${e.to}`}
            d={`M${x1},${y1 + 14} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2 - 14}`}
            fill="none"
            stroke={on ? "#F59E0B" : "var(--cf-border)"}
            strokeWidth={on ? 2 : 1.2}
            strokeDasharray={on ? "6 5" : undefined}
            animate={on && !reduce ? { strokeDashoffset: [0, -22] } : { strokeDashoffset: 0 }}
            transition={on && !reduce ? { repeat: Infinity, duration: 0.8, ease: "linear" } : { duration: 0 }}
            opacity={on ? 0.9 : 0.55}
          />
        );
      })}
      {CC_SCIS.map((s) => {
        const [x, y] = POS[s.id]!;
        const level = s.id === "SRS" ? 0 : (LEVEL.get(s.id) ?? 99);
        const on = lit >= level;
        const color = SCI_TYPE_META[s.type].color;
        return (
          <g key={s.id} transform={`translate(${x},${y})`}>
            {on && !reduce && (
              <motion.circle r={14} fill="none" stroke={level === 0 ? "#12B886" : "#F59E0B"} initial={{ r: 14, opacity: 0.8 }} animate={{ r: 34, opacity: 0 }} transition={{ duration: 0.9 }} />
            )}
            <rect x={-56} y={-14} width={112} height={28} rx={8} fill="var(--cf-surface)" stroke={on ? (level === 0 ? "#12B886" : "#F59E0B") : color} strokeOpacity={on ? 1 : 0.5} strokeWidth={on ? 1.6 : 1} />
            <circle cx={-44} cy={0} r={3.5} fill={color} />
            <text x={-34} y={4} fontSize={11} fontFamily="var(--font-jetbrains-mono)" fill="var(--cf-muted)">
              {s.key}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
