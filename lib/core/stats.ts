/**
 * Configuration status accounting metrics for the dashboard (spec §5.7).
 * Pure functions over plain records; the dashboard loads rows and calls these.
 */
import type { ChangeType, CrStatus, DecisionKind, EcoTaskStatus, Priority } from "./types";

const DAY_MS = 86_400_000;
export const daysBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / DAY_MS;

const average = (xs: readonly number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export interface CrTiming {
  createdAt: Date;
  closedAt?: Date | null;
  /** First CCA decision (APPROVE / REJECT / DEFER) for this CR. */
  firstDecisionAt?: Date | null;
}

/** Average days from submission to close, over closed CRs. `null` when none are closed. */
export function averageCycleTimeDays(crs: readonly CrTiming[]): number | null {
  return average(crs.filter((c) => c.closedAt).map((c) => daysBetween(c.createdAt, c.closedAt!)));
}

/** Average days from submission to the first CCA decision. */
export function averageDecisionTimeDays(crs: readonly CrTiming[]): number | null {
  return average(crs.filter((c) => c.firstDecisionAt).map((c) => daysBetween(c.createdAt, c.firstDecisionAt!)));
}

/** First APPROVE/REJECT/DEFER per CR, given all decisions (any order). REOPEN is ignored. */
export function firstDecisionDates(decisions: readonly { crId: string; decision: DecisionKind; createdAt: Date }[]): Map<string, Date> {
  const out = new Map<string, Date>();
  for (const d of decisions) {
    if (d.decision === "REOPEN") continue;
    const prev = out.get(d.crId);
    if (!prev || d.createdAt < prev) out.set(d.crId, d.createdAt);
  }
  return out;
}

/** approved / (approved + rejected); deferred is excluded. `null` when there are no final decisions. */
export function approvalRate(outcomes: { approved: number; rejected: number }): number | null {
  const total = outcomes.approved + outcomes.rejected;
  return total === 0 ? null : outcomes.approved / total;
}

/** Final outcome per CR from its latest decision (APPROVE / REJECT / DEFER), for approvalRate. */
export function countOutcomes(decisions: readonly { crId: string; decision: DecisionKind; createdAt: Date }[]) {
  const latest = new Map<string, { decision: DecisionKind; createdAt: Date }>();
  for (const d of decisions) {
    if (d.decision === "REOPEN") continue;
    const prev = latest.get(d.crId);
    if (!prev || d.createdAt >= prev.createdAt) latest.set(d.crId, d);
  }
  const counts = { approved: 0, rejected: 0, deferred: 0 };
  for (const { decision } of latest.values()) {
    if (decision === "APPROVE") counts.approved++;
    else if (decision === "REJECT") counts.rejected++;
    else counts.deferred++;
  }
  return counts;
}

export interface VolatilityRow {
  sciId: string;
  versions: number;
  unstable: boolean;
}

/**
 * Change volatility: versions per SCI in the last `windowDays` (default 30).
 * The top `topN` (default 5) most-changed SCIs with at least one version are flagged "unstable".
 * Sorted by count desc, ties by sciId for stable output.
 */
export function changeVolatility(
  versions: readonly { sciId: string; createdAt: Date }[],
  now: Date,
  opts: { windowDays?: number; topN?: number; allSciIds?: readonly string[] } = {},
): VolatilityRow[] {
  const { windowDays = 30, topN = 5, allSciIds = [] } = opts;
  const since = now.getTime() - windowDays * DAY_MS;
  const counts = new Map<string, number>(allSciIds.map((id) => [id, 0]));
  for (const v of versions) {
    if (v.createdAt.getTime() >= since && v.createdAt.getTime() <= now.getTime()) counts.set(v.sciId, (counts.get(v.sciId) ?? 0) + 1);
    else if (!counts.has(v.sciId)) counts.set(v.sciId, 0);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([sciId, n], i) => ({ sciId, versions: n, unstable: i < topN && n > 0 }));
}

/** Monday 00:00 UTC of the week containing `d`. */
export function startOfWeekUTC(d: Date): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7; // Monday = 0
  x.setUTCDate(x.getUTCDate() - dow);
  return x;
}

/** Opened vs closed CRs per week for the last `weeks` weeks (oldest first, current week last). */
export function openedVsClosedPerWeek(crs: readonly CrTiming[], now: Date, weeks = 8) {
  const current = startOfWeekUTC(now).getTime();
  const buckets = Array.from({ length: weeks }, (_, i) => ({
    weekStart: new Date(current - (weeks - 1 - i) * 7 * DAY_MS),
    opened: 0,
    closed: 0,
  }));
  const index = (d: Date) => {
    const i = weeks - 1 - Math.round((current - startOfWeekUTC(d).getTime()) / (7 * DAY_MS));
    return i >= 0 && i < weeks ? i : -1;
  };
  for (const c of crs) {
    const o = index(c.createdAt);
    if (o >= 0) buckets[o]!.opened++;
    if (c.closedAt) {
      const k = index(c.closedAt);
      if (k >= 0) buckets[k]!.closed++;
    }
  }
  return buckets;
}

/** Count records by a key, including zero for every key in `keys` (keeps chart categories stable). */
export function countBy<K extends string>(items: readonly { [k: string]: unknown }[], field: string, keys: readonly K[]): Record<K, number> {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  for (const it of items) {
    const k = it[field] as K;
    if (k in out) out[k]++;
  }
  return out;
}

export const crsByStatus = (crs: readonly { status: CrStatus }[], keys: readonly CrStatus[]) => countBy(crs, "status", keys);
export const crsByType = (crs: readonly { type: ChangeType }[], keys: readonly ChangeType[]) => countBy(crs, "type", keys);
export const crsByPriority = (crs: readonly { priority: Priority }[], keys: readonly Priority[]) => countBy(crs, "priority", keys);

/** ECO tasks past their due date and not yet checked in. */
export function overdueTasks<T extends { dueDate: Date; status: EcoTaskStatus }>(tasks: readonly T[], now: Date): T[] {
  return tasks.filter((t) => t.status !== "CHECKED_IN" && t.dueDate.getTime() < now.getTime());
}

/** CRs closed after the last baseline: the next release's candidates. */
export function closedSince<T extends { status: CrStatus; closedAt?: Date | null }>(crs: readonly T[], since: Date | null): T[] {
  return crs.filter((c) => c.status === "CLOSED" && c.closedAt && (!since || c.closedAt > since));
}

/** Rounds to one decimal for display (4.333 → 4.3); null-safe. */
export const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
