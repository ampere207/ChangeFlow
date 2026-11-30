import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/core/permissions";

/**
 * Everything a change-control service needs. Services never import Next.js, so the same code runs
 * from server actions, the seed (with back-dated `now`) and the DB integration tests.
 */
export interface ServiceCtx {
  tx: Prisma.TransactionClient;
  projectId: string;
  user: { id: string; name: string };
  actor: Actor;
  /** Timestamp for every record written (the seed back-dates it). */
  now: Date;
}
