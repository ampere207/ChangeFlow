import { describe, expect, it } from "vitest";
import {
  approvalRate,
  averageCycleTimeDays,
  averageDecisionTimeDays,
  changeVolatility,
  closedSince,
  countOutcomes,
  crsByPriority,
  crsByStatus,
  crsByType,
  firstDecisionDates,
  openedVsClosedPerWeek,
  overdueTasks,
  round1,
  startOfWeekUTC,
} from "../stats";
import { CHANGE_TYPES, CR_STATUSES, PRIORITIES, type DecisionKind } from "../types";

const DAY0 = new Date("2026-11-02T09:00:00Z"); // a Monday
const day = (n: number) => new Date(DAY0.getTime() + n * 86_400_000);

describe("dashboard metrics (spec §11)", () => {
  it("avg cycle time = (4 + 6 + 3) / 3 = 4.33 days", () => {
    const crs = [
      { createdAt: day(0), closedAt: day(4) },
      { createdAt: day(1), closedAt: day(7) },
      { createdAt: day(2), closedAt: day(5) },
    ];
    expect(averageCycleTimeDays(crs)).toBeCloseTo(4.33, 2);
    expect(round1(averageCycleTimeDays(crs))).toBe(4.3);
  });

  it("6 approved, 2 rejected, 1 deferred → approval rate 75% (deferred excluded)", () => {
    const decisions = [
      ...Array.from({ length: 6 }, (_, i) => ({ crId: `a${i}`, decision: "APPROVE" as DecisionKind, createdAt: day(1) })),
      ...Array.from({ length: 2 }, (_, i) => ({ crId: `r${i}`, decision: "REJECT" as DecisionKind, createdAt: day(1) })),
      { crId: "d0", decision: "DEFER" as DecisionKind, createdAt: day(1) },
    ];
    const outcomes = countOutcomes(decisions);
    expect(outcomes).toEqual({ approved: 6, rejected: 2, deferred: 1 });
    expect(approvalRate(outcomes)).toBe(0.75);
  });

  it("SCI with 5 versions in the last 30 days, others ≤ 2 → flagged unstable in the top 5", () => {
    const now = day(40);
    const versions = [
      ...Array.from({ length: 5 }, (_, i) => ({ sciId: "hot", createdAt: day(20 + i) })),
      { sciId: "b", createdAt: day(30) },
      { sciId: "b", createdAt: day(31) },
      { sciId: "c", createdAt: day(35) },
    ];
    const rows = changeVolatility(versions, now);
    expect(rows[0]).toEqual({ sciId: "hot", versions: 5, unstable: true });
    expect(rows.slice(0, 5).some((r) => r.sciId === "hot" && r.unstable)).toBe(true);
  });
});

describe("metric details", () => {
  it("cycle and decision time ignore unfinished CRs; null when none", () => {
    expect(averageCycleTimeDays([{ createdAt: day(0) }])).toBeNull();
    expect(averageDecisionTimeDays([{ createdAt: day(0), firstDecisionAt: day(2) }, { createdAt: day(1), firstDecisionAt: day(2) }, { createdAt: day(0) }])).toBe(1.5);
  });
  it("first decision ignores REOPEN and picks the earliest", () => {
    const m = firstDecisionDates([
      { crId: "x", decision: "DEFER", createdAt: day(3) },
      { crId: "x", decision: "REOPEN", createdAt: day(1) },
      { crId: "x", decision: "APPROVE", createdAt: day(5) },
    ]);
    expect(m.get("x")).toEqual(day(3));
  });
  it("outcome uses the latest decision (deferred then approved counts as approved)", () => {
    expect(
      countOutcomes([
        { crId: "x", decision: "DEFER", createdAt: day(1) },
        { crId: "x", decision: "REOPEN", createdAt: day(2) },
        { crId: "x", decision: "APPROVE", createdAt: day(3) },
      ]),
    ).toEqual({ approved: 1, rejected: 0, deferred: 0 });
    expect(approvalRate({ approved: 0, rejected: 0 })).toBeNull();
  });
  it("volatility excludes old versions, keeps zero rows and caps flags at top N", () => {
    const now = day(40);
    const rows = changeVolatility(
      [
        { sciId: "old", createdAt: day(1) },
        ...["a", "b", "c", "d", "e", "f"].map((s) => ({ sciId: s, createdAt: day(39) })),
      ],
      now,
      { allSciIds: ["idle"] },
    );
    expect(rows.find((r) => r.sciId === "old")).toEqual({ sciId: "old", versions: 0, unstable: false });
    expect(rows.find((r) => r.sciId === "idle")?.versions).toBe(0);
    expect(rows.filter((r) => r.unstable).map((r) => r.sciId)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("weeks start on Monday (UTC)", () => {
    expect(startOfWeekUTC(new Date("2026-11-08T23:00:00Z")).toISOString()).toBe("2026-11-02T00:00:00.000Z");
    expect(startOfWeekUTC(new Date("2026-11-02T00:00:00Z")).toISOString()).toBe("2026-11-02T00:00:00.000Z");
  });
  it("opened vs closed per week", () => {
    const now = day(15); // week 3 (Nov 16)
    const b = openedVsClosedPerWeek(
      [
        { createdAt: day(0), closedAt: day(8) },
        { createdAt: day(1) },
        { createdAt: day(14), closedAt: day(15) },
        { createdAt: day(-100), closedAt: day(-90) },
      ],
      now,
      3,
    );
    expect(b.map((x) => x.weekStart.toISOString().slice(0, 10))).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    expect(b.map((x) => [x.opened, x.closed])).toEqual([
      [2, 0],
      [0, 1],
      [1, 1],
    ]);
  });
  it("counts by status / type / priority include zeros", () => {
    const crs = [
      { status: "CLOSED" as const, type: "CORRECTIVE" as const, priority: "HIGH" as const },
      { status: "CLOSED" as const, type: "PERFECTIVE" as const, priority: "LOW" as const },
    ];
    expect(crsByStatus(crs, CR_STATUSES).CLOSED).toBe(2);
    expect(crsByStatus(crs, CR_STATUSES).SUBMITTED).toBe(0);
    expect(crsByType(crs, CHANGE_TYPES)).toEqual({ CORRECTIVE: 1, ADAPTIVE: 0, PERFECTIVE: 1, PREVENTIVE: 0 });
    expect(crsByPriority(crs, PRIORITIES).CRITICAL).toBe(0);
  });
  it("overdue tasks and next-release candidates", () => {
    const now = day(10);
    expect(
      overdueTasks(
        [
          { id: 1, dueDate: day(5), status: "TODO" as const },
          { id: 2, dueDate: day(5), status: "CHECKED_IN" as const },
          { id: 3, dueDate: day(12), status: "CHECKED_OUT" as const },
        ],
        now,
      ).map((t) => t.id),
    ).toEqual([1]);
    const crs = [
      { id: "a", status: "CLOSED" as const, closedAt: day(3) },
      { id: "b", status: "CLOSED" as const, closedAt: day(8) },
      { id: "c", status: "AUDIT" as const, closedAt: null },
    ];
    expect(closedSince(crs, day(5)).map((c) => c.id)).toEqual(["b"]);
    expect(closedSince(crs, null).map((c) => c.id)).toEqual(["a", "b"]);
  });
});
