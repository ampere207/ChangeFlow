import { describe, expect, it } from "vitest";
import {
  assertTransition,
  getAllowedTransitions,
  isTerminal,
  LIFECYCLE,
  TRANSITION_LIST,
  TRANSITIONS,
  transitionsBetween,
  type TransitionContext,
  type TransitionId,
  type TransitionPayload,
} from "../workflow";
import { DomainError } from "../errors";
import { PermissionError, type Actor } from "../permissions";
import { CR_STATUSES, type CrStatus, type Role } from "../types";

const actor = (id: string, ...roles: Role[]): Actor => ({ id, roles });
const ravi = actor("ravi", "REQUESTER");
const meera = actor("meera", "DEVELOPER");
const neha = actor("neha", "REVIEWER");
const vikram = actor("vikram", "CCA");
const sana = actor("sana", "AUDITOR");
const asha = actor("asha", "ADMIN");

const NOW = new Date("2026-11-30T10:00:00Z");
const FUTURE = new Date("2026-12-31T00:00:00Z");
const cr = (status: CrStatus) => ({ status, requesterId: "ravi" });

/** The right actor + a valid payload + satisfied context for every §5.4 transition. */
const VALID: { [T in TransitionId]: { from: CrStatus; by: Actor | "SYSTEM"; payload: TransitionPayload<T>; ctx?: TransitionContext } } = {
  START_EVALUATION: { from: "SUBMITTED", by: meera, payload: {} },
  SUBMIT_EVALUATION: {
    from: "UNDER_EVALUATION",
    by: meera,
    payload: { affectedSciIds: ["event"], effortDays: 3, riskLevel: "MEDIUM", riskDescription: "Touches seat counts", impactSummary: "Event + tests" },
  },
  APPROVE: { from: "PENDING_DECISION", by: vikram, payload: { comment: "Worth it" } },
  REJECT: { from: "PENDING_DECISION", by: vikram, payload: { comment: "Out of scope" } },
  DEFER: { from: "PENDING_DECISION", by: vikram, payload: { comment: "After exams", revisitDate: FUTURE }, ctx: { now: NOW } },
  REOPEN: { from: "DEFERRED", by: vikram, payload: {} },
  ISSUE_ECO: {
    from: "APPROVED",
    by: vikram,
    payload: { tasks: [{ sciId: "event", assigneeId: "meera", description: "Add waitlist", dueDate: FUTURE }] },
    ctx: { affectedSciIds: ["event"] },
  },
  COMPLETE_WORK: { from: "IN_PROGRESS", by: "SYSTEM", payload: {}, ctx: { allTasksCheckedIn: true } },
  APPROVE_REVIEW: { from: "IN_REVIEW", by: neha, payload: {}, ctx: { versionAuthorIds: ["meera"], unreviewedSciIds: [] } },
  REQUEST_CHANGES: { from: "IN_REVIEW", by: neha, payload: { comment: "Missing null check" }, ctx: { versionAuthorIds: ["meera"] } },
  PASS_AUDIT: { from: "AUDIT", by: sana, payload: {}, ctx: { workerIds: ["meera"], unansweredAuditQuestions: [] } },
  FAIL_AUDIT: { from: "AUDIT", by: sana, payload: { findings: "Test plan not updated" }, ctx: { workerIds: ["meera"] } },
  WITHDRAW: { from: "IN_PROGRESS", by: ravi, payload: {} },
};

const EXPECTED_TO: Record<TransitionId, CrStatus> = {
  START_EVALUATION: "UNDER_EVALUATION",
  SUBMIT_EVALUATION: "PENDING_DECISION",
  APPROVE: "APPROVED",
  REJECT: "REJECTED",
  DEFER: "DEFERRED",
  REOPEN: "PENDING_DECISION",
  ISSUE_ECO: "IN_PROGRESS",
  COMPLETE_WORK: "IN_REVIEW",
  APPROVE_REVIEW: "AUDIT",
  REQUEST_CHANGES: "IN_PROGRESS",
  PASS_AUDIT: "CLOSED",
  FAIL_AUDIT: "IN_PROGRESS",
  WITHDRAW: "WITHDRAWN",
};

function run<T extends TransitionId>(id: T, status: CrStatus, by: Actor | "SYSTEM", payload: TransitionPayload<T>, ctx?: TransitionContext) {
  return () => assertTransition(id, cr(status), by, payload, ctx);
}

describe("every valid §5.4 transition with the right role is allowed (spec §11)", () => {
  it.each(Object.keys(VALID) as TransitionId[])("%s", (id) => {
    const v = VALID[id] as (typeof VALID)["APPROVE"];
    const res = assertTransition(id as "APPROVE", cr(v.from), v.by, v.payload, v.ctx);
    expect(res.to).toBe(EXPECTED_TO[id]);
  });

  it("an admin can perform every human transition (except where self-bans apply)", () => {
    for (const id of Object.keys(VALID) as TransitionId[]) {
      const v = VALID[id] as (typeof VALID)["APPROVE"];
      if (v.by === "SYSTEM") continue;
      expect(() => assertTransition(id as "APPROVE", cr(v.from), asha, v.payload, v.ctx)).not.toThrow();
    }
  });

  it("withdraw is allowed from every non-terminal state", () => {
    for (const s of CR_STATUSES.filter((s) => !isTerminal(s))) {
      expect(assertTransition("WITHDRAW", cr(s), ravi, {}).to).toBe("WITHDRAWN");
    }
  });
});

describe("rejections required by spec §11", () => {
  it("Requester tries APPROVE → rejected (role)", () => {
    expect(run("APPROVE", "PENDING_DECISION", ravi, {})).toThrow(PermissionError);
    try {
      run("APPROVE", "PENDING_DECISION", ravi, {})();
    } catch (e) {
      expect((e as PermissionError).code).toBe("FORBIDDEN_ROLE");
    }
  });

  it("CCA rejects without reason → rejected (validation)", () => {
    expect(run("REJECT", "PENDING_DECISION", vikram, { comment: "" })).toThrow(/reason/i);
    expect(run("REJECT", "PENDING_DECISION", vikram, { comment: "   " })).toThrow(DomainError);
    expect(run("REJECT", "PENDING_DECISION", vikram, {} as never)).toThrow(DomainError);
  });

  it("SUBMITTED → CLOSED → rejected (invalid transition)", () => {
    expect(transitionsBetween("SUBMITTED", "CLOSED")).toEqual([]);
    try {
      run("PASS_AUDIT", "SUBMITTED", sana, {}, { workerIds: [] })();
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      expect((e as DomainError).code).toBe("INVALID_TRANSITION");
    }
  });

  it("Reviewer reviews own change → rejected", () => {
    const nehaDev = actor("neha", "REVIEWER", "DEVELOPER");
    for (const id of ["APPROVE_REVIEW", "REQUEST_CHANGES"] as const) {
      try {
        run(id, "IN_REVIEW", nehaDev, { comment: "x" }, { versionAuthorIds: ["neha"], unreviewedSciIds: [] })();
        expect.unreachable();
      } catch (e) {
        expect((e as PermissionError).code).toBe("SELF_REVIEW");
      }
    }
  });

  it("Auditor audits a change they worked on → rejected", () => {
    const sanaDev = actor("sana", "AUDITOR", "DEVELOPER");
    try {
      run("PASS_AUDIT", "AUDIT", sanaDev, {}, { workerIds: ["sana"], unansweredAuditQuestions: [] })();
      expect.unreachable();
    } catch (e) {
      expect((e as PermissionError).code).toBe("SELF_AUDIT");
    }
  });
});

describe("required fields and guards", () => {
  it("defer needs a reason and a future revisit date", () => {
    expect(run("DEFER", "PENDING_DECISION", vikram, { comment: "later" } as never)).toThrow(/revisit date/i);
    expect(run("DEFER", "PENDING_DECISION", vikram, { comment: "later", revisitDate: new Date("2026-01-01") }, { now: NOW })).toThrow(/future/);
  });
  it("evaluation needs affected SCIs and positive effort", () => {
    const base = VALID.SUBMIT_EVALUATION.payload;
    expect(run("SUBMIT_EVALUATION", "UNDER_EVALUATION", meera, { ...base, affectedSciIds: [] })).toThrow(/affected SCI/);
    expect(run("SUBMIT_EVALUATION", "UNDER_EVALUATION", meera, { ...base, effortDays: 0 })).toThrow(/effort/i);
  });
  it("ECO needs tasks, unique SCIs, and only evaluated SCIs", () => {
    const task = { sciId: "event", assigneeId: "meera", description: "x", dueDate: FUTURE };
    expect(run("ISSUE_ECO", "APPROVED", vikram, { tasks: [] })).toThrow(/at least one/);
    expect(run("ISSUE_ECO", "APPROVED", vikram, { tasks: [task, task] })).toThrow(/only once/);
    expect(run("ISSUE_ECO", "APPROVED", vikram, { tasks: [{ ...task, sciId: "payment" }] }, { affectedSciIds: ["event"] })).toThrow(/confirmed/);
  });
  it("COMPLETE_WORK is system-only and needs all tasks checked in", () => {
    expect(run("COMPLETE_WORK", "IN_PROGRESS", "SYSTEM", {}, { allTasksCheckedIn: false })).toThrow(/checked in/);
    expect(run("COMPLETE_WORK", "IN_PROGRESS", asha, {}, { allTasksCheckedIn: true })).toThrow(/automatically/);
    expect(run("APPROVE", "PENDING_DECISION", "SYSTEM", {})).toThrow(/person/);
  });
  it("review approval needs every SCI reviewed; audit pass needs every answer", () => {
    expect(run("APPROVE_REVIEW", "IN_REVIEW", neha, {}, { versionAuthorIds: [], unreviewedSciIds: ["payment"] })).toThrow(/approved review/);
    expect(run("PASS_AUDIT", "AUDIT", sana, {}, { workerIds: [], unansweredAuditQuestions: [3] })).toThrow(/every audit question/);
  });
  it("audit failure needs findings; request-changes needs a comment", () => {
    expect(run("FAIL_AUDIT", "AUDIT", sana, { findings: "" }, { workerIds: [] })).toThrow(/Findings/);
    expect(run("REQUEST_CHANGES", "IN_REVIEW", neha, { comment: "" }, { versionAuthorIds: [] })).toThrow(DomainError);
  });
  it("terminal states allow nothing", () => {
    for (const s of ["REJECTED", "CLOSED", "WITHDRAWN"] as const) {
      expect(TRANSITION_LIST.filter((t) => t.from.includes(s))).toEqual([]);
      expect(run("WITHDRAW", s, ravi, {})).toThrow(/Can't/);
    }
  });
  it("only requester or admin can withdraw", () => {
    expect(run("WITHDRAW", "SUBMITTED", vikram, {})).toThrow(PermissionError);
  });
});

describe("getAllowedTransitions", () => {
  const ids = (status: CrStatus, a: Actor, ctx?: TransitionContext) => getAllowedTransitions(cr(status), a, ctx).map((t) => t.id).sort();

  it("CCA on a pending CR sees approve/reject/defer", () => {
    expect(ids("PENDING_DECISION", vikram)).toEqual(["APPROVE", "DEFER", "REJECT"]);
  });
  it("requester sees only withdraw on their own CR", () => {
    expect(ids("PENDING_DECISION", ravi)).toEqual(["WITHDRAW"]);
    expect(getAllowedTransitions({ status: "PENDING_DECISION", requesterId: "someone" }, ravi)).toEqual([]);
  });
  it("never offers SYSTEM transitions", () => {
    expect(ids("IN_PROGRESS", asha)).toEqual(["WITHDRAW"]);
  });
  it("hides review actions from the author", () => {
    expect(ids("IN_REVIEW", neha, { versionAuthorIds: ["neha"] })).toEqual([]);
    expect(ids("IN_REVIEW", neha, { versionAuthorIds: ["meera"] })).toEqual(["APPROVE_REVIEW", "REQUEST_CHANGES"]);
  });
  it("nothing from terminal states", () => {
    expect(ids("CLOSED", asha)).toEqual([]);
  });
});

describe("transition table shape", () => {
  it("every transition has an activity type and a consequence", () => {
    for (const t of TRANSITION_LIST) {
      expect(t.activity).toMatch(/^cr\./);
      expect(t.consequence.length).toBeGreaterThan(10);
      expect(TRANSITIONS[t.id]).toBe(t);
    }
  });
  it("happy-path lifecycle is connected", () => {
    for (let i = 0; i < LIFECYCLE.length - 1; i++) {
      expect(transitionsBetween(LIFECYCLE[i]!, LIFECYCLE[i + 1]!).length).toBeGreaterThan(0);
    }
  });
  it("Kanban lookup finds the transition(s) between two columns", () => {
    expect(transitionsBetween("IN_REVIEW", "IN_PROGRESS").map((t) => t.id)).toEqual(["REQUEST_CHANGES"]);
    expect(transitionsBetween("AUDIT", "IN_PROGRESS").map((t) => t.id)).toEqual(["FAIL_AUDIT"]);
  });
});
