import type { LucideIcon } from "lucide-react";
import { CountUp } from "./count-up";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  decimals = 0,
  suffix,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number | null;
  decimals?: number;
  suffix?: string;
  hint?: string;
  icon: LucideIcon;
  tone?: "warning" | "danger";
}) {
  return (
    <div className="cf-card flex flex-col gap-1 p-4">
      <div className="flex items-center justify-between text-small text-muted-foreground">
        <span>{label}</span>
        <Icon className={cn("size-4", tone === "warning" && "text-warning-ink", tone === "danger" && "text-danger-ink")} aria-hidden="true" />
      </div>
      <div className="font-heading text-kpi font-bold">{value === null ? <span className="text-muted-foreground">—</span> : <CountUp value={value} decimals={decimals} suffix={suffix} />}</div>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
