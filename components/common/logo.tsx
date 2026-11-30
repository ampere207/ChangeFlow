import { cn } from "@/lib/utils";

/** ChangeFlow mark: three nodes with a flowing edge (graphite + jade). */
export function Logo({ className, withWordmark = true }: { className?: string; withWordmark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
        <rect x="1" y="1" width="22" height="22" rx="6" className="fill-primary/15 stroke-primary/40" strokeWidth="1" />
        <path d="M7 8.5 C 11 8.5, 11 15.5, 17 15.5" className="stroke-primary" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="7" cy="8.5" r="2.2" className="fill-primary" />
        <circle cx="17" cy="15.5" r="2.2" className="fill-primary" />
        <circle cx="17" cy="8.5" r="1.6" className="fill-muted-foreground/60" />
      </svg>
      {withWordmark && <span className="font-heading text-[15px] font-bold tracking-tight">ChangeFlow</span>}
    </span>
  );
}
