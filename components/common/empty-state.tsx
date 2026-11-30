import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Empty state: icon + one sentence + action (spec §8). */
export function EmptyState({ icon: Icon, title, action, className }: { icon: LucideIcon; title: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("cf-card flex flex-col items-center justify-center gap-3 px-6 py-14 text-center", className)}>
      <span className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="max-w-sm text-muted-foreground">{title}</p>
      {action}
    </div>
  );
}
