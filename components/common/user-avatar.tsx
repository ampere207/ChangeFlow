import { cn } from "@/lib/utils";

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** Coloured-initials avatar (no images needed). */
export function UserAvatar({ name, color, size = 28, className }: { name: string; color: string; size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#0D0F12] select-none", className)}
      style={{ width: size, height: size, background: color, fontSize: Math.max(10, Math.round(size * 0.4)) }}
    >
      {initials(name)}
    </span>
  );
}
