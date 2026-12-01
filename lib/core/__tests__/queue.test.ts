import { describe, expect, it } from "vitest";
import { buildQueue, type QueueCr, type QueueTask } from "../queue";
import type { Actor } from "../permissions";

const now = new Date("2026-12-01T10:00:00Z");
const day = (n: number) => new Date(now.getTime() - n * 86_400_000);
const cr = (n: number, status: QueueCr["status"], extra: Partial<QueueCr> = {}): QueueCr => ({
  id: `cr${n}`,
  number: n,
  title: `CR ${n}`,
  status,
  requesterId: "ravi",
  updatedAt: day(n),
  ctx: {},
  ...extra,
});
const crs = [
  cr(1, "SUBMITTED"),
  cr(2, "PENDING_DECISION"),
  cr(3, "APPROVED"),
  cr(4, "IN_REVIEW", { ctx: { versionAuthorIds: ["rita"] } }),
  cr(5, "AUDIT", { ctx: { workerIds: ["meera", "sana"] } }),
  cr(6, "AUDIT", { ctx: { workerIds: ["meera"] } }),
  cr(7, "DEFERRED", { revisitDate: day(-5) }),
  cr(8, "DEFERRED", { revisitDate: day(1) }),
  cr(9, "CLOSED"),
];
const tasks: QueueTask[] = [
  { id: "t1", crId: "cr10", crNumber: 10, crTitle: "x", crStatus: "IN_PROGRESS", sciKey: "SCI-SRC-001", assigneeId: "meera", status: "TODO", dueDate: day(0) },
  { id: "t2", crId: "cr10", crNumber: 10, crTitle: "x", crStatus: "IN_PROGRESS", sciKey: "SCI-SRC-002", assigneeId: "meera", status: "CHECKED_IN", dueDate: day(0) },
  { id: "t3", crId: "cr11", crNumber: 11, crTitle: "y", crStatus: "IN_PROGRESS", sciKey: "SCI-SRC-003", assigneeId: "karthik", status: "CHECKED_OUT", dueDate: day(0) },
];
const q = (a: Actor) => buildQueue(a, crs, tasks, now).map((i) => `${i.kind}:${i.crNumber}`).sort();

describe("buildQueue", () => {
  it("developer: evaluations and their own ECO tasks", () => {
    expect(q({ id: "meera", roles: ["DEVELOPER"] })).toEqual(["evaluate:1", "work:10"]);
  });
  it("CCA: decisions, ECOs to issue and deferred CRs whose revisit date has passed", () => {
    expect(q({ id: "vikram", roles: ["CCA"] })).toEqual(["decide:2", "issue_eco:3", "revisit:8"]);
  });
  it("reviewer: only changes they didn't author", () => {
    expect(q({ id: "neha", roles: ["REVIEWER"] })).toEqual(["review:4"]);
    expect(q({ id: "rita", roles: ["REVIEWER"] })).toEqual([]);
  });
  it("auditor: skips changes they worked on", () => {
    expect(q({ id: "sana", roles: ["AUDITOR"] })).toEqual(["audit:6"]);
  });
  it("requester has nothing waiting", () => {
    expect(q({ id: "ravi", roles: ["REQUESTER"] })).toEqual([]);
  });
  it("labels the work item by lock state", () => {
    const items = buildQueue({ id: "karthik", roles: ["DEVELOPER"] }, [], tasks, now);
    expect(items.map((i) => i.action)).toEqual(["Check in SCI-SRC-003"]);
  });
});
