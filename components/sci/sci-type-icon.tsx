import { BookOpen, Code2, Database, FileText, FlaskConical, Layers, Package, type LucideIcon } from "lucide-react";
import type { SciType } from "@/lib/core/types";
import { SCI_TYPE_META } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

export const SCI_TYPE_ICON: Record<SciType, LucideIcon> = {
  REQUIREMENTS: FileText,
  DESIGN: Layers,
  DATABASE: Database,
  SOURCE: Code2,
  TEST: FlaskConical,
  MANUAL: BookOpen,
  OTHER: Package,
};

export function SciTypeIcon({ type, className, boxed = true }: { type: SciType; className?: string; boxed?: boolean }) {
  const Icon = SCI_TYPE_ICON[type];
  const color = SCI_TYPE_META[type].color;
  if (!boxed) return <Icon className={cn("size-4 shrink-0", className)} style={{ color }} aria-label={SCI_TYPE_META[type].label} />;
  return (
    <span
      className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-md", className)}
      style={{ background: `${color}1f`, color }}
      title={SCI_TYPE_META[type].label}
    >
      <Icon className="size-4" aria-label={SCI_TYPE_META[type].label} />
    </span>
  );
}
