/**
 * Role-based permissions (CHANGEFLOW_SPEC §4, EXECUTION_PLAN D3).
 * Every server action calls `can()` / `assertCan()`; the UI only uses it to hide buttons.
 */
import type { Role, SciStatus } from "./types";

export interface Actor {
  id: string;
  /** Roles held in the current project. */
  roles: readonly Role[];
}

/** Resource shape each action needs to be decided. */
export interface ActionResources {
  /** Creating a project: allowed for anyone who is ADMIN in some project (or when no project exists yet). */
  "project.create": { isAdminSomewhere: boolean; anyProjectExists: boolean };
  "project.view": Record<string, never>;
  "members.manage": Record<string, never>;

  "sci.create": Record<string, never>;
  "sci.editDraft": { ownerId: string; status: SciStatus };
  "sci.requestReview": { ownerId: string; status: SciStatus };
  "sci.attach": { ownerId: string };
  "attachment.delete": { uploadedById: string };
  "dependency.manage": Record<string, never>;
  "sci.checkOut": { assigneeId: string };
  "sci.checkIn": { checkedOutById: string | null };
  "sci.forceRelease": Record<string, never>;

  "baseline.create": Record<string, never>;
  "baseline.audit": Record<string, never>;

  "cr.create": Record<string, never>;
  "cr.comment": Record<string, never>;
  "cr.withdraw": { requesterId: string };
  "cr.evaluate": Record<string, never>;
  "cr.decide": Record<string, never>;
  "eco.issue": Record<string, never>;
  /** `authorIds` = authors of the version(s) being reviewed. */
  "cr.review": { authorIds: readonly string[] };
  /** `authorIds` = every version author and ECO assignee on the CR. */
  "cr.audit": { authorIds: readonly string[] };

  "ai.use": Record<string, never>;
}

export type Action = keyof ActionResources;

export type PermissionCode = "NOT_MEMBER" | "FORBIDDEN_ROLE" | "SELF_REVIEW" | "SELF_AUDIT" | "NOT_OWNER" | "NOT_ASSIGNEE" | "LOCKED" | "INVALID_STATE";

export type PermissionResult = { allowed: true } | { allowed: false; code: PermissionCode; reason: string };

const ALLOW: PermissionResult = { allowed: true };
const deny = (code: PermissionCode, reason: string): PermissionResult => ({ allowed: false, code, reason });

const has = (actor: Actor, ...roles: Role[]) => actor.roles.includes("ADMIN") || roles.some((r) => actor.roles.includes(r));

function needRole(actor: Actor, roles: Role[], what: string): PermissionResult {
  const who = roles.length ? [...roles, "ADMIN"].join(" / ") : "a project admin";
  return has(actor, ...roles) ? ALLOW : deny("FORBIDDEN_ROLE", `Only ${who} can ${what}.`);
}

type Rule<A extends Action> = (actor: Actor, resource: ActionResources[A]) => PermissionResult;

const RULES: { [A in Action]: Rule<A> } = {
  "project.create": (_a, r) =>
    r.isAdminSomewhere || !r.anyProjectExists ? ALLOW : deny("FORBIDDEN_ROLE", "Only a project admin can create projects."),
  "project.view": () => ALLOW,
  "members.manage": (a) => needRole(a, [], "manage members and roles"),

  "sci.create": (a) => needRole(a, ["DEVELOPER"], "register configuration items"),
  "sci.editDraft": (a, r) => {
    if (r.status !== "DRAFT") return deny("INVALID_STATE", "Only draft items can be edited directly. Baselined items need an approved change request.");
    if (r.ownerId === a.id || has(a, "DEVELOPER")) return ALLOW;
    return deny("NOT_OWNER", "Only the owner or a developer can edit this draft.");
  },
  "sci.requestReview": (a, r) => {
    if (r.status !== "DRAFT") return deny("INVALID_STATE", "Only draft items can be sent for review.");
    if (r.ownerId === a.id || has(a, "DEVELOPER")) return ALLOW;
    return deny("NOT_OWNER", "Only the owner or a developer can request a review.");
  },
  "sci.attach": (a, r) =>
    r.ownerId === a.id || has(a, "DEVELOPER") ? ALLOW : deny("NOT_OWNER", "Only the owner or a developer can attach files to this item."),
  "attachment.delete": (a, r) =>
    r.uploadedById === a.id || has(a) ? ALLOW : deny("NOT_OWNER", "Only the uploader or an admin can delete this file."),
  "dependency.manage": (a) => needRole(a, ["DEVELOPER"], "manage dependencies"),
  "sci.checkOut": (a, r) => {
    if (!a.roles.includes("DEVELOPER") && !a.roles.includes("ADMIN")) return deny("FORBIDDEN_ROLE", "Only developers can check out items.");
    return r.assigneeId === a.id ? ALLOW : deny("NOT_ASSIGNEE", "Only the developer assigned on the ECO can check out this item.");
  },
  "sci.checkIn": (a, r) =>
    r.checkedOutById === a.id ? ALLOW : deny("LOCKED", "Only the developer holding the lock can check this item in."),
  "sci.forceRelease": (a) => needRole(a, [], "force-release a lock"),

  "baseline.create": (a) => needRole(a, ["CCA"], "create baselines"),
  "baseline.audit": (a) => needRole(a, ["AUDITOR"], "audit baselines"),

  "cr.create": () => ALLOW,
  "cr.comment": () => ALLOW,
  "cr.withdraw": (a, r) =>
    r.requesterId === a.id || has(a) ? ALLOW : deny("FORBIDDEN_ROLE", "Only the requester or an admin can withdraw this change request."),
  "cr.evaluate": (a) => needRole(a, ["DEVELOPER"], "evaluate change requests"),
  "cr.decide": (a) => needRole(a, ["CCA"], "decide on change requests"),
  "eco.issue": (a) => needRole(a, ["CCA"], "issue engineering change orders"),
  "cr.review": (a, r) => {
    const role = needRole(a, ["REVIEWER"], "review changes");
    if (!role.allowed) return role;
    return r.authorIds.includes(a.id) ? deny("SELF_REVIEW", "You can't review a change you authored.") : ALLOW;
  },
  "cr.audit": (a, r) => {
    const role = needRole(a, ["AUDITOR"], "audit changes");
    if (!role.allowed) return role;
    return r.authorIds.includes(a.id) ? deny("SELF_AUDIT", "You can't audit a change you worked on.") : ALLOW;
  },

  "ai.use": () => ALLOW,
};

/** Is `actor` (a member of the current project) allowed to perform `action` on `resource`? */
export function can<A extends Action>(actor: Actor | null, action: A, resource: ActionResources[A]): PermissionResult {
  if (action === "project.create") return (RULES[action] as Rule<A>)(actor ?? { id: "", roles: [] }, resource);
  if (!actor) return deny("NOT_MEMBER", "You are not a member of this project.");
  return (RULES[action] as Rule<A>)(actor, resource);
}

export class PermissionError extends Error {
  constructor(
    public readonly code: PermissionCode,
    message: string,
  ) {
    super(message);
    this.name = "PermissionError";
  }
}

/** Throws `PermissionError` when not allowed. Use in server actions. */
export function assertCan<A extends Action>(actor: Actor | null, action: A, resource: ActionResources[A]): void {
  const result = can(actor, action, resource);
  if (!result.allowed) throw new PermissionError(result.code, result.reason);
}
