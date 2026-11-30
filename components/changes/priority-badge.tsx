import type { ChangeType, Priority } from "@/lib/core/types";
import { CHANGE_TYPE_META, PRIORITY_META } from "./meta";

export function PriorityBadge({ priority }: { priority: Priority }) {
  const m = PRIORITY_META[priority];
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium" style={{ color: m.color }}>
      <span className="size-1.5 rounded-full" style={{ background: m.color }} aria-hidden="true" />
      {m.label}
    </span>
  );
}

export function TypeBadge({ type }: { type: ChangeType }) {
  return (
    <span className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase" title={CHANGE_TYPE_META[type].hint}>
      {CHANGE_TYPE_META[type].label}
    </span>
  );
}
