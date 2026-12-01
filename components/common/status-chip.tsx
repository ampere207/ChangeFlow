import { Lock } from "lucide-react";
import type { CrStatus, SciStatus } from "@/lib/core/types";
import { CR_STATUS_META } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

export const SCI_STATUS_META: Record<SciStatus, { label: string; color: string }> = {
  DRAFT: { label: "Draft", color: "#9097A3" },
  UNDER_REVIEW: { label: "Under review", color: "#38BDF8" },
  BASELINED: { label: "Baselined", color: "#12B886" },
  CHECKED_OUT: { label: "Checked out", color: "#F59E0B" },
};

function Chip({ label, color, icon, className }: { label: string; color: string; icon?: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-foreground transition-colors", className)}
      style={{ background: `${color}1f`, boxShadow: `inset 0 0 0 1px ${color}55` }}
    >
      {/* The state colour is carried by the dot/icon and tint; the label stays in the text colour for contrast. */}
      {icon ? <span style={{ color }}>{icon}</span> : <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden="true" />}
      {label}
    </span>
  );
}

export function SciStatusChip({ status, className }: { status: SciStatus; className?: string }) {
  const m = SCI_STATUS_META[status];
  const locked = status === "BASELINED" || status === "CHECKED_OUT";
  return <Chip label={m.label} color={m.color} className={className} icon={locked ? <Lock className="size-3" aria-hidden="true" /> : undefined} />;
}

export function CrStatusChip({ status, className }: { status: CrStatus; className?: string }) {
  const m = CR_STATUS_META[status];
  return <Chip label={m.label} color={m.color} className={className} />;
}
