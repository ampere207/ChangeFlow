import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export interface ActivityInput {
  projectId: string;
  actorId: string;
  /** e.g. "cr.submitted", "sci.checked_in", "member.roles_changed" */
  type: string;
  entityType: "PROJECT" | "MEMBER" | "SCI" | "VERSION" | "DEPENDENCY" | "BASELINE" | "CR" | "ECO" | "REVIEW" | "AUDIT" | "COMMENT";
  entityId: string;
  summary: string;
  meta?: Prisma.InputJsonValue;
  createdAt?: Date;
}

/** Record an ActivityEvent. Always call inside the same transaction as the change it describes. */
export function recordActivity(tx: Tx, e: ActivityInput) {
  return tx.activityEvent.create({ data: { ...e, meta: e.meta ?? {} } });
}

export interface NotifyInput {
  projectId: string;
  type: string;
  title: string;
  link: string;
  createdAt?: Date;
}

/** Create in-app notifications for several users (deduplicated, never notifies the actor). */
export function notify(tx: Tx, userIds: Iterable<string>, n: NotifyInput, actorId?: string) {
  const ids = [...new Set(userIds)].filter((id) => id !== actorId);
  if (ids.length === 0) return Promise.resolve({ count: 0 });
  return tx.notification.createMany({ data: ids.map((userId) => ({ userId, ...n })) });
}
