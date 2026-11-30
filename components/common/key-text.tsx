import { cn } from "@/lib/utils";

/** IDs, keys and versions are always rendered in JetBrains Mono (spec §8/§9). */
export function KeyText({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[0.92em] tracking-tight tabular", className)}>{children}</span>;
}
