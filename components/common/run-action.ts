"use client";

import { toast } from "sonner";
import type { ActionResult } from "@/lib/actions/_action";

/** Runs a server action result through a toast. Returns data on success, undefined on failure. */
export async function runAction<T>(p: Promise<ActionResult<T>>, success?: string): Promise<T | undefined> {
  const res = await p;
  if (!res.ok) {
    toast.error(res.error);
    return undefined;
  }
  if (success) toast.success(success);
  return res.data;
}
