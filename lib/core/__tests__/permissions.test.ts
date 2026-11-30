import { describe, expect, it } from "vitest";
import { assertCan, can, PermissionError, type Actor } from "../permissions";

const actor = (id: string, ...roles: Actor["roles"][number][]): Actor => ({ id, roles });
const asha = actor("asha", "ADMIN");
const ravi = actor("ravi", "REQUESTER");
const meera = actor("meera", "DEVELOPER");
const neha = actor("neha", "REVIEWER");
const vikram = actor("vikram", "CCA");
const sana = actor("sana", "AUDITOR");
const none = {} as Record<string, never>;

describe("role matrix (spec §4)", () => {
  it.each([
    ["cr.decide", vikram, true],
    ["cr.decide", ravi, false],
    ["cr.decide", meera, false],
    ["cr.decide", asha, true],
    ["eco.issue", vikram, true],
    ["eco.issue", neha, false],
    ["baseline.create", vikram, true],
    ["baseline.create", meera, false],
    ["cr.evaluate", meera, true],
    ["cr.evaluate", ravi, false],
    ["sci.create", meera, true],
    ["sci.create", ravi, false],
    ["members.manage", asha, true],
    ["members.manage", vikram, false],
    ["sci.forceRelease", asha, true],
    ["sci.forceRelease", meera, false],
    ["baseline.audit", sana, true],
    ["baseline.audit", neha, false],
    ["cr.create", ravi, true],
    ["cr.create", sana, true],
    ["cr.comment", neha, true],
  ] as const)("%s by %s → %s", (action, who, expected) => {
    expect(can(who, action as "cr.decide", none).allowed).toBe(expected);
  });

  it("Requester tries APPROVE → rejected (role)", () => {
    const r = can(ravi, "cr.decide", none);
    expect(r).toMatchObject({ allowed: false, code: "FORBIDDEN_ROLE" });
  });

  it("non-member is refused", () => {
    expect(can(null, "cr.create", none)).toMatchObject({ allowed: false, code: "NOT_MEMBER" });
  });

  it("multiple roles per project combine", () => {
    const both = actor("x", "DEVELOPER", "REVIEWER");
    expect(can(both, "cr.evaluate", none).allowed).toBe(true);
    expect(can(both, "cr.review", { authorIds: ["meera"] }).allowed).toBe(true);
  });
});

describe("self-review / self-audit bans (D3)", () => {
  it("reviewer cannot review own change", () => {
    const dualNeha = actor("neha", "REVIEWER", "DEVELOPER");
    expect(can(dualNeha, "cr.review", { authorIds: ["neha"] })).toMatchObject({ allowed: false, code: "SELF_REVIEW" });
    expect(can(neha, "cr.review", { authorIds: ["meera"] }).allowed).toBe(true);
  });
  it("admin is also bound by the self-review ban", () => {
    expect(can(asha, "cr.review", { authorIds: ["asha"] })).toMatchObject({ allowed: false, code: "SELF_REVIEW" });
  });
  it("auditor cannot audit a change they worked on", () => {
    expect(can(sana, "cr.audit", { authorIds: ["sana", "meera"] })).toMatchObject({ allowed: false, code: "SELF_AUDIT" });
    expect(can(sana, "cr.audit", { authorIds: ["meera"] }).allowed).toBe(true);
  });
  it("non-reviewer gets a role error, not a self-review error", () => {
    expect(can(meera, "cr.review", { authorIds: ["meera"] })).toMatchObject({ code: "FORBIDDEN_ROLE" });
  });
});

describe("resource rules", () => {
  it("only the ECO assignee can check out", () => {
    expect(can(meera, "sci.checkOut", { assigneeId: "meera" }).allowed).toBe(true);
    expect(can(actor("karthik", "DEVELOPER"), "sci.checkOut", { assigneeId: "meera" })).toMatchObject({ code: "NOT_ASSIGNEE" });
    expect(can(ravi, "sci.checkOut", { assigneeId: "ravi" })).toMatchObject({ code: "FORBIDDEN_ROLE" });
  });
  it("only the lock holder can check in", () => {
    expect(can(meera, "sci.checkIn", { checkedOutById: "meera" }).allowed).toBe(true);
    expect(can(asha, "sci.checkIn", { checkedOutById: "meera" })).toMatchObject({ code: "LOCKED" });
  });
  it("baselined SCIs are read-only", () => {
    expect(can(meera, "sci.editDraft", { ownerId: "meera", status: "BASELINED" })).toMatchObject({ code: "INVALID_STATE" });
    expect(can(meera, "sci.editDraft", { ownerId: "other", status: "DRAFT" }).allowed).toBe(true);
    expect(can(ravi, "sci.editDraft", { ownerId: "ravi", status: "DRAFT" }).allowed).toBe(true);
    expect(can(ravi, "sci.editDraft", { ownerId: "other", status: "DRAFT" })).toMatchObject({ code: "NOT_OWNER" });
  });
  it("withdraw: requester or admin only", () => {
    expect(can(ravi, "cr.withdraw", { requesterId: "ravi" }).allowed).toBe(true);
    expect(can(asha, "cr.withdraw", { requesterId: "ravi" }).allowed).toBe(true);
    expect(can(vikram, "cr.withdraw", { requesterId: "ravi" }).allowed).toBe(false);
  });
  it("project.create: admins anywhere, or first project", () => {
    expect(can(null, "project.create", { isAdminSomewhere: false, anyProjectExists: false }).allowed).toBe(true);
    expect(can(null, "project.create", { isAdminSomewhere: false, anyProjectExists: true }).allowed).toBe(false);
    expect(can(null, "project.create", { isAdminSomewhere: true, anyProjectExists: true }).allowed).toBe(true);
  });
  it("draft review requests and remaining actions", () => {
    expect(can(ravi, "sci.requestReview", { ownerId: "ravi", status: "DRAFT" }).allowed).toBe(true);
    expect(can(ravi, "sci.requestReview", { ownerId: "x", status: "DRAFT" })).toMatchObject({ code: "NOT_OWNER" });
    expect(can(meera, "sci.requestReview", { ownerId: "x", status: "BASELINED" })).toMatchObject({ code: "INVALID_STATE" });
    expect(can(meera, "dependency.manage", none).allowed).toBe(true);
    expect(can(neha, "dependency.manage", none).allowed).toBe(false);
    expect(can(ravi, "project.view", none).allowed).toBe(true);
    expect(can(ravi, "ai.use", none).allowed).toBe(true);
  });
  it("attachments: owner/developer attach, uploader/admin delete", () => {
    expect(can(ravi, "sci.attach", { ownerId: "ravi" }).allowed).toBe(true);
    expect(can(ravi, "sci.attach", { ownerId: "x" })).toMatchObject({ code: "NOT_OWNER" });
    expect(can(meera, "sci.attach", { ownerId: "x" }).allowed).toBe(true);
    expect(can(ravi, "attachment.delete", { uploadedById: "ravi" }).allowed).toBe(true);
    expect(can(meera, "attachment.delete", { uploadedById: "ravi" }).allowed).toBe(false);
    expect(can(asha, "attachment.delete", { uploadedById: "ravi" }).allowed).toBe(true);
  });
  it("assertCan throws PermissionError", () => {
    expect(() => assertCan(ravi, "cr.decide", none)).toThrow(PermissionError);
  });
});
