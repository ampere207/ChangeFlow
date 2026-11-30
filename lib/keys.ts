import type { Prisma } from "@prisma/client";
import { formatSciKey, SCI_KEY_PREFIX, type SciType } from "@/lib/core/types";

/** Atomically increments a per-project counter (INSERT … ON CONFLICT DO UPDATE) and returns the new value. */
export async function nextCounter(tx: Prisma.TransactionClient, projectId: string, scope: string): Promise<number> {
  const c = await tx.keyCounter.upsert({
    where: { projectId_scope: { projectId, scope } },
    create: { projectId, scope, value: 1 },
    update: { value: { increment: 1 } },
  });
  return c.value;
}

export async function nextSciKey(tx: Prisma.TransactionClient, projectId: string, type: SciType) {
  return formatSciKey(type, await nextCounter(tx, projectId, SCI_KEY_PREFIX[type]));
}
