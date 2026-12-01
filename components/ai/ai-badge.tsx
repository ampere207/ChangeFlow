import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export function AiBadge({ className, label = "AI-suggested" }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-ai/15 px-2 py-0.5 text-[11px] font-medium text-ai-ink", className)}>
      <Sparkles className="size-3" aria-hidden="true" /> {label}
    </span>
  );
}
