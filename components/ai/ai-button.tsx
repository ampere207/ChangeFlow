"use client";

import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useShell } from "@/components/shell/app-shell";
import { cn } from "@/lib/utils";

/** Violet, animated-border button for AI actions. Disabled with an explanation when no key is set. */
export function AiButton({ children, onClick, loading, disabled, size = "default", className }: { children: React.ReactNode; onClick: () => void; loading?: boolean; disabled?: boolean; size?: "sm" | "default"; className?: string }) {
  const { aiEnabled } = useShell();
  const button = (
    <Button
      type="button"
      variant="ghost"
      size={size}
      onClick={onClick}
      disabled={!aiEnabled || disabled || loading}
      className={cn("cf-ai-border text-ai-ink hover:bg-ai/10 hover:text-ai-ink", !aiEnabled && "opacity-60", className)}
      aria-busy={loading}
    >
      {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {children}
    </Button>
  );
  if (aiEnabled) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0}>{button}</span>
      </TooltipTrigger>
      <TooltipContent>AI is off — add ANTHROPIC_API_KEY to .env to enable it. Everything else works without it.</TooltipContent>
    </Tooltip>
  );
}
