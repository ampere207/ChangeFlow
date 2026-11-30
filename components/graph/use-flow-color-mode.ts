"use client";

import { useTheme } from "next-themes";

export function useFlowColorMode(): "dark" | "light" {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "light" ? "light" : "dark";
}
