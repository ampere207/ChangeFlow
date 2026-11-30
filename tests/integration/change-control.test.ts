/**
 * Server-side enforcement of the change-control rules (spec §13 "every workflow rule is enforced
 * server-side (verified by tests)"). These run the same services the server actions call.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as svc from "@/lib/services/change-control";
import { DomainError } from "@/lib/core/errors";
import { PermissionError } from "@/lib/core/permissions";
import { as, inDays, makeWorld, prisma, status, taskFor, toInProgress, type World } from "./helpers";

let w: World;
beforeEach(async () => {
  w = await makeWorld();
});
afterAll(() => prisma.$disconnect());

const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof PermissionError || e instanceof DomainError) return e.code;
    throw e;
  }
  return "OK";
};

describe("full change flow (Register → … → Close)", () => {
  it("closes a CR, records versions, reviews, audit and activity, and re-baselines the SCI", async () => {
    const crId = await toInProgress(w);
    expect(await status(crId)).toBe("IN_PROGRESS");
    const task = await taskFor(crId, w.sci.a);

    await as(w, "dev", (c) => svc.checkOut(c, task));
    expect((await prisma.sci.findUniqueOrThrow({ where: { id: w.sci.a } })).status).toBe("CHECKED_OUT");
    await as(w, "dev", (c) => svc.saveWorkingCopy(c, task, "// A\nexport const fixed = true;\n"));
    const res = await as(w, "dev", (c) => svc.checkIn(c, task, "Fix A"));
    expect(res).toEqual({ version: "1.1", from: "1.0" });
    expect(await status(crId)).toBe("IN_REVIEW"); // SYSTEM transition fired

    const r = await as(w, "rev", (c) => svc.reviewSci(c, crId, { sciId: w.sci.a, verdict: "APPROVED" }));
    expect(r.movedTo).toBe("AUDIT");

    await as(w, "aud", (c) =>
      svc.submitAudit(c, crId, {
        result: "PASS",
        answers: { 1: { value: "YES" }, 2: { value: "YES" }, 3: { value: "YES" }, 4: { value: "YES" }, 5: { value: "YES" }, 6: { value: "YES", note: "ok" } },
      }),
    );
    const cr = await prisma.changeRequest.findUniqueOrThrow({ where: { id: crId } });
    expect(cr.status).toBe("CLOSED");
    expect(cr.closedAt).not.toBeNull();
    const sci = await prisma.sci.findUniqueOrThrow({ where: { id: w.sci.a }, include: { currentVersion: true } });
    expect(sci.status).toBe("BASELINED");
    expect(sci.currentVersion?.crId).toBe(crId);
    expect(sci.checkedOutById).toBeNull();
    const types = (await prisma.activityEvent.findMany({ where: { projectId: w.projectId }, orderBy: { createdAt: "asc" } })).map((e) => e.type);
    expect(types).toEqual(
      expect.arrayContaining(["cr.submitted", "cr.evaluated", "cr.approved", "cr.eco_issued", "sci.checked_out", "sci.checked_in", "cr.ready_for_review", "cr.review_approved", "cr.closed"]),
    );
  });
});

describe("guards enforced on the server", () => {
  it("requester cannot approve (role)", async () => {
    const { id } = await as(w, "req", (c) => svc.createChangeRequest(c, { title: "Some change", description: "Describe it well", reason: "reason", type: "PERFECTIVE", priority: "LOW", relatedSciIds: [] }));
    await as(w, "dev", (c) => svc.startEvaluation(c, id));
    await as(w, "dev", (c) => svc.submitEvaluation(c, id, { affectedSciIds: [w.sci.a], effortDays: 1, riskLevel: "LOW", riskDescription: "r", impactSummary: "i" }));
    expect(await code(as(w, "req", (c) => svc.decide(c, id, { decision: "APPROVE" })))).toBe("FORBIDDEN_ROLE");
    expect(await code(as(w, "cca", (c) => svc.decide(c, id, { decision: "REJECT", comment: "" })))).toBe("VALIDATION");
    expect(await status(id)).toBe("PENDING_DECISION");
  });

  it("invalid transitions are rejected (approve a SUBMITTED CR)", async () => {
    const { id } = await as(w, "req", (c) => svc.createChangeRequest(c, { title: "Some change", description: "Describe it well", reason: "reason", type: "PERFECTIVE", priority: "LOW", relatedSciIds: [] }));
    expect(await code(as(w, "cca", (c) => svc.decide(c, id, { decision: "APPROVE" })))).toBe("INVALID_TRANSITION");
    expect(await status(id)).toBe("SUBMITTED");
  });

  it("a reviewer cannot review their own change", async () => {
    const crId = await toInProgress(w, { assignee: "devrev" });
    const task = await taskFor(crId, w.sci.a);
    await as(w, "devrev", (c) => svc.checkOut(c, task));
    await as(w, "devrev", (c) => svc.checkIn(c, task, "Change A", "// changed\n"));
    expect(await code(as(w, "devrev", (c) => svc.reviewSci(c, crId, { sciId: w.sci.a, verdict: "APPROVED" })))).toBe("SELF_REVIEW");
    expect(await status(crId)).toBe("IN_REVIEW");
  });

  it("only the ECO assignee can check out; only the holder can check in", async () => {
    const crId = await toInProgress(w);
    const task = await taskFor(crId, w.sci.a);
    expect(await code(as(w, "dev2", (c) => svc.checkOut(c, task)))).toBe("NOT_ASSIGNEE");
    await as(w, "dev", (c) => svc.checkOut(c, task));
    expect(await code(as(w, "admin", (c) => svc.checkIn(c, task, "sneaky", "x")))).toBe("LOCKED");
  });

  it("checking in an unchanged working copy is refused", async () => {
    const crId = await toInProgress(w);
    const task = await taskFor(crId, w.sci.a);
    await as(w, "dev", (c) => svc.checkOut(c, task));
    expect(await code(as(w, "dev", (c) => svc.checkIn(c, task, "nothing")))).toBe("VALIDATION");
  });

  it("ECO cannot target drafts or non-developers", async () => {
    const { id } = await as(w, "req", (c) => svc.createChangeRequest(c, { title: "Some change", description: "Describe it well", reason: "reason", type: "PERFECTIVE", priority: "LOW", relatedSciIds: [] }));
    await as(w, "dev", (c) => svc.startEvaluation(c, id));
    await as(w, "dev", (c) => svc.submitEvaluation(c, id, { affectedSciIds: [w.sci.a, w.sci.draft], effortDays: 1, riskLevel: "LOW", riskDescription: "r", impactSummary: "i" }));
    await as(w, "cca", (c) => svc.decide(c, id, { decision: "APPROVE" }));
    expect(await code(as(w, "cca", (c) => svc.issueEco(c, id, [{ sciId: w.sci.draft, assigneeId: w.users.dev.id, description: "x", dueDate: inDays(2) }])))).toBe("VALIDATION");
    expect(await code(as(w, "cca", (c) => svc.issueEco(c, id, [{ sciId: w.sci.a, assigneeId: w.users.req.id, description: "x", dueDate: inDays(2) }])))).toBe("VALIDATION");
    expect(await code(as(w, "cca", (c) => svc.issueEco(c, id, [{ sciId: w.sci.b, assigneeId: w.users.dev.id, description: "x", dueDate: inDays(2) }])))).toBe("VALIDATION"); // not evaluated
    expect(await status(id)).toBe("APPROVED");
  });
});

describe("locking", () => {
  it("two simultaneous check-outs of the same SCI: exactly one wins", async () => {
    const cr1 = await toInProgress(w, { assignee: "dev" });
    const cr2 = await toInProgress(w, { assignee: "dev2" });
    const [t1, t2] = [await taskFor(cr1, w.sci.a), await taskFor(cr2, w.sci.a)];
    const results = await Promise.allSettled([as(w, "dev", (c) => svc.checkOut(c, t1)), as(w, "dev2", (c) => svc.checkOut(c, t2))]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0]!.reason as DomainError).code).toBe("LOCKED");
    expect((failed[0]!.reason as DomainError).message).toMatch(/^Locked by dev2? since \d\d:\d\d\.$/);
    const tasks = await prisma.ecoTask.findMany({ where: { id: { in: [t1, t2] } } });
    expect(tasks.filter((t) => t.status === "CHECKED_OUT")).toHaveLength(1);
  });

  it("admin force-release frees the lock and resets the task; others cannot", async () => {
    const crId = await toInProgress(w);
    const task = await taskFor(crId, w.sci.a);
    await as(w, "dev", (c) => svc.checkOut(c, task));
    expect(await code(as(w, "cca", (c) => svc.forceRelease(c, w.sci.a)))).toBe("FORBIDDEN_ROLE");
    await as(w, "admin", (c) => svc.forceRelease(c, w.sci.a));
    const sci = await prisma.sci.findUniqueOrThrow({ where: { id: w.sci.a } });
    expect([sci.status, sci.checkedOutById]).toEqual(["BASELINED", null]);
    expect((await prisma.ecoTask.findUniqueOrThrow({ where: { id: task } })).status).toBe("TODO");
  });

  it("withdrawing a CR releases its locks", async () => {
    const crId = await toInProgress(w);
    await as(w, "dev", async (c) => svc.checkOut(c, await taskFor(crId, w.sci.a)));
    await as(w, "req", (c) => svc.withdraw(c, crId, "no longer needed"));
    expect(await status(crId)).toBe("WITHDRAWN");
    expect((await prisma.sci.findUniqueOrThrow({ where: { id: w.sci.a } })).checkedOutById).toBeNull();
  });
});

describe("review rounds and audits", () => {
  it("request changes → back to IN_PROGRESS, round 2, rework, re-review → AUDIT", async () => {
    const crId = await toInProgress(w);
    const task = await taskFor(crId, w.sci.a);
    await as(w, "dev", (c) => svc.checkOut(c, task));
    await as(w, "dev", (c) => svc.checkIn(c, task, "first try", "// v1\n"));
    expect(await code(as(w, "rev", (c) => svc.reviewSci(c, crId, { sciId: w.sci.a, verdict: "CHANGES_REQUESTED" })))).toBe("VALIDATION"); // comment required
    await as(w, "rev", (c) => svc.reviewSci(c, crId, { sciId: w.sci.a, verdict: "CHANGES_REQUESTED", comment: "missing null check" }));
    const cr = await prisma.changeRequest.findUniqueOrThrow({ where: { id: crId } });
    expect([cr.status, cr.reviewRound]).toEqual(["IN_PROGRESS", 2]);
    await as(w, "dev", (c) => svc.checkOut(c, task));
    const v = await as(w, "dev", (c) => svc.checkIn(c, task, "second try", "// v2 with null check\n"));
    expect(v.version).toBe("1.2");
    expect((await as(w, "rev", (c) => svc.reviewSci(c, crId, { sciId: w.sci.a, verdict: "APPROVED" }))).movedTo).toBe("AUDIT");
  });

  it("audit: self-audit refused, fail needs findings, impacted-but-untouched needs justification", async () => {
    const crId = await toInProgress(w, { affected: [w.sci.a, w.sci.b] }); // B impacted but not in the ECO
    const task = await taskFor(crId, w.sci.a);
    await as(w, "dev", (c) => svc.checkOut(c, task));
    await as(w, "dev", (c) => svc.checkIn(c, task, "change", "// new\n"));
    await as(w, "rev", (c) => svc.reviewSci(c, crId, { sciId: w.sci.a, verdict: "APPROVED" }));

    const yes = { 1: { value: "YES" as const }, 2: { value: "YES" as const }, 3: { value: "YES" as const }, 4: { value: "YES" as const }, 5: { value: "YES" as const }, 6: { value: "YES" as const } };
    expect(await code(as(w, "dev", (c) => svc.submitAudit(c, crId, { result: "PASS", answers: yes })))).toBe("FORBIDDEN_ROLE");
    expect(await code(as(w, "aud", (c) => svc.submitAudit(c, crId, { result: "PASS", answers: yes })))).toBe("VALIDATION"); // check 6 needs a note
    expect(await code(as(w, "aud", (c) => svc.submitAudit(c, crId, { result: "FAIL", answers: {} })))).toBe("VALIDATION"); // findings
    await as(w, "aud", (c) => svc.submitAudit(c, crId, { result: "FAIL", answers: {}, findings: "B was not reviewed for impact" }));
    const cr = await prisma.changeRequest.findUniqueOrThrow({ where: { id: crId } });
    expect([cr.status, cr.reviewRound]).toEqual(["IN_PROGRESS", 2]);
    expect((await prisma.ecoTask.findUniqueOrThrow({ where: { id: task } })).status).toBe("TODO");
  });

  it("baseline audit flags SCIs with an open change", async () => {
    await toInProgress(w);
    const bl = await prisma.baseline.findFirstOrThrow({ where: { projectId: w.projectId } });
    expect(await code(as(w, "dev", (c) => svc.auditBaseline(c, bl.id)))).toBe("FORBIDDEN_ROLE");
    const res = await as(w, "aud", (c) => svc.auditBaseline(c, bl.id));
    expect(res.result).toBe("FAIL");
    expect(res.issues.map((i) => i.problem)).toEqual(["OPEN_CR"]);
  });
});
