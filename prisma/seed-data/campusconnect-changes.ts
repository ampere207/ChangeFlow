/**
 * Change requests for the CampusConnect demo (spec §10), replayed through the real change-control
 * services (EXECUTION_PLAN D12) with back-dated timestamps — so every record obeys the workflow rules.
 *
 * Final states: CR-008…CR-011 CLOSED · CR-012 AUDIT · CR-013 IN_REVIEW · CR-014 PENDING_DECISION ·
 * CR-015 SUBMITTED · CR-016 REJECTED · CR-017 DEFERRED · CR-018 APPROVED · CR-019 IN_PROGRESS (locked) ·
 * CR-020 UNDER_EVALUATION · CR-021 WITHDRAWN.
 */
import type { PrismaClient, User } from "@prisma/client";
import type { CcSciId } from "../../lib/core/fixtures/campusconnect";
import type { Role } from "../../lib/core/types";
import * as svc from "../../lib/services/change-control";
import type { ServiceCtx } from "../../lib/services/context";
import type { AuditAnswers } from "../../lib/core/audit";

type UserKey = "asha" | "ravi" | "meera" | "karthik" | "neha" | "vikram" | "sana";

export interface ChangeSeedEnv {
  prisma: PrismaClient;
  projectId: string;
  users: Record<string, User>;
  roles: Record<string, Role[]>;
  sciIds: Record<CcSciId, string>;
  now: Date;
}

interface Step {
  at: Date;
  as: UserKey;
  run: (ctx: ServiceCtx, h: Helpers) => Promise<void>;
}

interface Helpers {
  cr: (n: number) => string;
  sci: (id: CcSciId) => string;
  user: (k: UserKey) => string;
  task: (n: number, sci: CcSciId) => Promise<string>;
  content: (sci: CcSciId) => Promise<string>;
}

const allYes = (justification?: string): AuditAnswers => ({
  1: { value: "YES", note: "Only the ECO items changed." },
  2: { value: "YES", note: "Approved in technical review." },
  3: { value: "YES" },
  4: { value: "YES" },
  5: { value: "YES" },
  6: { value: "YES", note: justification ?? "All impacted items were updated." },
});

export async function seedChanges(env: ChangeSeedEnv) {
  const { prisma, projectId, users, roles, sciIds, now } = env;
  const at = (days: number, hour: number) => {
    const d = new Date(now.getTime() - days * 86_400_000);
    d.setHours(hour, (hour * 17) % 60, 0, 0);
    return d;
  };
  const due = (from: Date, days: number) => new Date(from.getTime() + days * 86_400_000).toISOString();

  const crIds = new Map<number, string>();
  const h: Helpers = {
    cr: (n) => crIds.get(n)!,
    sci: (id) => sciIds[id],
    user: (k) => users[k]!.id,
    task: async (n, sci) => (await prisma.ecoTask.findFirstOrThrow({ where: { eco: { crId: crIds.get(n)! }, sciId: sciIds[sci] } })).id,
    content: async (sci) => (await prisma.sci.findUniqueOrThrow({ where: { id: sciIds[sci] }, include: { currentVersion: true } })).currentVersion!.content,
  };
  const create = (n: number, input: Omit<svc.NewCrInput, "relatedSciIds"> & { related: CcSciId[] }) => async (ctx: ServiceCtx) => {
    const { related, ...rest } = input;
    const res = await svc.createChangeRequest(ctx, { ...rest, relatedSciIds: related.map((r) => sciIds[r]) });
    if (res.number !== n) throw new Error(`Seed expected CR-${n}, got CR-${res.number}`);
    crIds.set(n, res.id);
  };
  const evaluate =
    (n: number, affected: CcSciId[], e: Omit<svc.EvaluationInput, "affectedSciIds">) =>
    async (ctx: ServiceCtx) => {
      await svc.startEvaluation(ctx, crIds.get(n)!);
      await svc.submitEvaluation(ctx, crIds.get(n)!, { ...e, affectedSciIds: affected.map((a) => sciIds[a]) });
    };
  /** Check out, edit and check in within one step. */
  const work = (n: number, sci: CcSciId, summary: string, edit: (c: string) => string) => async (ctx: ServiceCtx) => {
    const taskId = await h.task(n, sci);
    await svc.checkOut(ctx, taskId);
    const next = edit(await h.content(sci));
    await svc.checkIn(ctx, taskId, summary, next);
  };
  const approveEco = (n: number, comment: string, tasks: { sci: CcSciId; to: UserKey; what: string; days: number }[]) => async (ctx: ServiceCtx) =>
    svc.approveAndIssueEco(
      ctx,
      crIds.get(n)!,
      comment,
      tasks.map((t) => ({ sciId: sciIds[t.sci], assigneeId: users[t.to]!.id, description: t.what, dueDate: due(ctx.now, t.days) })),
    );
  const review = (n: number, sci: CcSciId) => async (ctx: ServiceCtx) => void (await svc.reviewSci(ctx, crIds.get(n)!, { sciId: sciIds[sci], verdict: "APPROVED", comment: "Looks good." }));

  const steps: Step[] = [
    // ── CR-008 Reject weak passwords — CLOSED ──
    { at: at(24, 10), as: "ravi", run: create(8, { title: "Reject weak passwords at sign-up", description: "Students can sign up with one-character passwords. Require at least 8 characters.", reason: "Accounts with trivial passwords were taken over during the hackathon week.", type: "PREVENTIVE", priority: "MEDIUM", related: ["Auth"] }) },
    { at: at(23, 11), as: "karthik", run: evaluate(8, ["Auth", "Test plan"], { effortDays: 0.5, riskLevel: "LOW", riskDescription: "Existing users are unaffected; only new sign-ups are checked.", impactSummary: "Validation in Auth.signUp; one new test case.", testingNeeded: ["Sign-up with a 7-character password is rejected"], alternatives: ["Enforce on next login instead"] }) },
    { at: at(22, 15), as: "vikram", run: approveEco(8, "Low risk, clear benefit.", [{ sci: "Auth", to: "karthik", what: "Reject passwords shorter than 8 characters in signUp", days: 4 }]) },
    { at: at(21, 12), as: "karthik", run: work(8, "Auth", "Enforce minimum password length", (c) => c.replace('  const hash = await bcrypt.hash(password, 10);', '  if (password.length < 8) throw new Error("Password must be at least 8 characters");\n  const hash = await bcrypt.hash(password, 10);')) },
    { at: at(20, 14), as: "neha", run: review(8, "Auth") },
    { at: at(19, 11), as: "sana", run: async (ctx) => svc.submitAudit(ctx, h.cr(8), { result: "PASS", answers: allYes("The test plan already covers sign-up validation generically (TC-01).") }) },

    // ── CR-009 Index payments — CLOSED ──
    { at: at(23, 9), as: "karthik", run: create(9, { title: "Index payments by registration", description: "Looking up the payment for a registration scans the whole payments table.", reason: "Confirmation page takes 3 s during fest week.", type: "PREVENTIVE", priority: "LOW", related: ["DB schema"] }) },
    { at: at(22, 10), as: "meera", run: evaluate(9, ["DB schema"], { effortDays: 0.25, riskLevel: "LOW", riskDescription: "Index creation locks the table briefly; run off-peak.", impactSummary: "One CREATE INDEX statement.", testingNeeded: ["EXPLAIN shows an index scan"], alternatives: [] }) },
    { at: at(20, 16), as: "vikram", run: approveEco(9, "Approved; deploy at night.", [{ sci: "DB schema", to: "meera", what: "Add index on payments(registration_id)", days: 3 }]) },
    { at: at(18, 10), as: "meera", run: work(9, "DB schema", "Index payments.registration_id", (c) => c + "\nCREATE INDEX payments_registration_idx ON payments(registration_id);\n") },
    { at: at(17, 15), as: "neha", run: review(9, "DB schema") },
    { at: at(17, 17), as: "sana", run: async (ctx) => svc.submitAudit(ctx, h.cr(9), { result: "PASS", answers: allYes() }) },

    // ── CR-010 Refund policy in manual — CLOSED ──
    { at: at(21, 9), as: "ravi", run: create(10, { title: "Document the refund policy", description: "Students keep asking how refunds work when an event is cancelled.", reason: "Help-desk load.", type: "PERFECTIVE", priority: "LOW", related: ["User manual"] }) },
    { at: at(20, 11), as: "karthik", run: evaluate(10, ["User manual"], { effortDays: 0.5, riskLevel: "LOW", riskDescription: "Documentation only.", impactSummary: "New Refunds section in the user manual.", testingNeeded: [], alternatives: ["FAQ page on the website"] }) },
    { at: at(19, 16), as: "vikram", run: approveEco(10, "", [{ sci: "User manual", to: "karthik", what: "Add a Refunds section", days: 5 }]) },
    { at: at(16, 12), as: "karthik", run: work(10, "User manual", "Add refunds section", (c) => c.replace("## Getting help", "## Refunds\nIf an event is cancelled you are refunded in full within 7 days. If you cancel, refunds are available until 48 hours before the event.\n\n## Getting help")) },
    { at: at(15, 14), as: "neha", run: review(10, "User manual") },
    { at: at(15, 16), as: "sana", run: async (ctx) => svc.submitAudit(ctx, h.cr(10), { result: "PASS", answers: allYes() }) },

    // ── CR-011 Duplicate registration bug — CLOSED (spec §10) ──
    { at: at(18, 9), as: "ravi", run: create(11, { title: "Fix duplicate registration bug", description: "Double-clicking **Register** creates two registrations for the same student and event, and both count against capacity.", reason: "Events showed as full while seats were empty.", type: "CORRECTIVE", priority: "HIGH", related: ["Registration"] }) },
    { at: at(17, 10), as: "karthik", run: evaluate(11, ["Registration", "Test plan", "Payment", "Notification"], { effortDays: 1.5, riskLevel: "MEDIUM", riskDescription: "Touches the booking path used by every event.", impactSummary: "Guard in Registration.register; new regression test. Payment and Notification read registrations but need no change.", testingNeeded: ["Double submit creates one registration", "Existing registrations unaffected"], alternatives: ["Unique DB constraint only (needs data clean-up first)"] }) },
    { at: at(16, 15), as: "vikram", run: approveEco(11, "Approved — high impact on capacity.", [{ sci: "Registration", to: "karthik", what: "Reject a second registration for the same student and event", days: 3 }, { sci: "Test plan", to: "meera", what: "Add a regression case for double registration", days: 4 }]) },
    { at: at(14, 11), as: "karthik", run: work(11, "Registration", "Reject duplicate registrations", (c) => c.replace('  if ((await seatsTaken(eventId)) >= event.capacity) throw new Error("Event is full");', '  const existing = await db.registrations.findOne({ student_id: studentId, event_id: eventId, status_not: "CANCELLED" });\n  if (existing) throw new Error("You are already registered for this event");\n  if ((await seatsTaken(eventId)) >= event.capacity) throw new Error("Event is full");')) },
    { at: at(13, 10), as: "meera", run: work(11, "Test plan", "Add duplicate-registration regression case", (c) => c + "| TC-10 | FR-3 | Double-click Register | One registration, second attempt rejected |\n") },
    { at: at(11, 14), as: "neha", run: review(11, "Registration") },
    { at: at(11, 15), as: "neha", run: review(11, "Test plan") },
    { at: at(9, 11), as: "sana", run: async (ctx) => svc.submitAudit(ctx, h.cr(11), { result: "PASS", answers: allYes("Payment and Notification only read registrations; the evaluator confirmed no change was needed.") }) },

    // ── CR-012 Update payment gateway SDK — AUDIT (spec §10) ──
    { at: at(14, 9), as: "asha", run: create(12, { title: "Update payment gateway SDK", description: "The gateway retires SDK v2 at the end of the month. Move to v3 (new orders API).", reason: "v2 calls will start failing after the deprecation date.", type: "ADAPTIVE", priority: "HIGH", related: ["Payment"] }) },
    { at: at(13, 12), as: "karthik", run: evaluate(12, ["Payment", "Test plan", "User manual"], { effortDays: 3, riskLevel: "HIGH", riskDescription: "Payments are revenue-critical; a mistake blocks all paid events.", impactSummary: "Payment module uses the new orders API; test plan gets SDK v3 cases. Manual may need new payment-method text.", testingNeeded: ["Sandbox order creation", "Signature verification with v3 keys"], alternatives: ["Keep v2 behind a proxy (only buys a month)"] }) },
    { at: at(12, 16), as: "vikram", run: approveEco(12, "Approved — must ship before the deadline.", [{ sci: "Payment", to: "karthik", what: "Move to SDK v3 orders API", days: 4 }, { sci: "Test plan", to: "meera", what: "Add SDK v3 sandbox cases", days: 5 }]) },
    { at: at(8, 11), as: "karthik", run: work(12, "Payment", "Migrate to gateway SDK v3", (c) => c.replace('import { gateway } from "./gateway-sdk";', 'import { createGateway } from "@payments/sdk-v3";\n\nconst gateway = createGateway({ apiVersion: "2026-09" });').replace("gateway.createOrder({ amount: event.feePaise,", "gateway.orders.create({ amountPaise: event.feePaise,")) },
    { at: at(7, 10), as: "meera", run: work(12, "Test plan", "SDK v3 sandbox cases", (c) => c + "| TC-11 | FR-4 | Create order with SDK v3 sandbox | Order id returned |\n") },
    { at: at(3, 11), as: "neha", run: review(12, "Payment") },
    { at: at(3, 12), as: "neha", run: review(12, "Test plan") },

    // ── CR-013 Remaining seats — IN_REVIEW (spec §10) ──
    { at: at(12, 9), as: "ravi", run: create(13, { title: "Show remaining seats on event page", description: "Show “12 seats left” on each event so students know whether to hurry.", reason: "Most-requested feature in the student survey.", type: "PERFECTIVE", priority: "MEDIUM", related: ["Event"] }) },
    { at: at(11, 11), as: "meera", run: evaluate(13, ["Event", "Registration"], { effortDays: 1, riskLevel: "LOW", riskDescription: "Read-only calculation.", impactSummary: "New seatsLeft() in Event; Registration's capacity check is unchanged.", testingNeeded: ["Count updates after a registration"], alternatives: [] }) },
    { at: at(9, 16), as: "vikram", run: approveEco(13, "", [{ sci: "Event", to: "meera", what: "Add seatsLeft(eventId)", days: 5 }]) },
    { at: at(2, 15), as: "meera", run: work(13, "Event", "Add seatsLeft helper", (c) => c + "\nexport async function seatsLeft(eventId: number) {\n  const event = await db.events.find(eventId);\n  return Math.max(0, event.capacity - (await seatsTaken(eventId)));\n}\n") },

    // ── CR-014 Waitlist — PENDING_DECISION (spec §10) ──
    { at: at(10, 10), as: "ravi", run: create(14, { title: "Add waitlist when an event is full", description: "When an event is full, let students join a waitlist and promote them automatically when someone cancels.", reason: "Popular workshops fill in minutes; cancellations leave empty seats.", type: "PERFECTIVE", priority: "HIGH", related: ["Registration", "Event"] }) },
    { at: at(4, 14), as: "meera", run: evaluate(14, ["Registration", "Event", "Notification", "DB schema", "Test plan", "User manual"], { effortDays: 6, riskLevel: "MEDIUM", riskDescription: "Promotion must be atomic or two students get the same seat.", impactSummary: "New waitlist table; registration cancel promotes the next student; notification on promotion; manual section.", testingNeeded: ["Concurrent cancellations promote exactly one student each", "Promoted student is notified"], alternatives: ["Manual waitlist managed by organisers"] }) },

    // ── CR-015 Dark mode — SUBMITTED (spec §10) ──
    { at: at(9, 9), as: "ravi", run: create(15, { title: "Dark mode for the app", description: "Add a dark theme that follows the phone setting.", reason: "Students use the app late at night.", type: "PERFECTIVE", priority: "LOW", related: ["Architecture"] }) },

    // ── CR-016 Cash payment — REJECTED (spec §10) ──
    { at: at(9, 12), as: "ravi", run: create(16, { title: "Allow cash payment at venue", description: "Let students reserve a seat and pay cash at the door.", reason: "Some students don't have UPI.", type: "PERFECTIVE", priority: "MEDIUM", related: ["Payment", "Registration"] }) },
    { at: at(8, 10), as: "karthik", run: evaluate(16, ["Payment", "Registration", "User manual"], { effortDays: 4, riskLevel: "HIGH", riskDescription: "Unpaid reservations block seats; cash can't be reconciled automatically.", impactSummary: "New unpaid-reservation state, venue check-in flow and reconciliation report.", testingNeeded: ["Reservation expiry"], alternatives: ["Volunteer-assisted UPI at the help desk"] }) },
    { at: at(6, 15), as: "vikram", run: async (ctx) => svc.decide(ctx, h.cr(16), { decision: "REJECT", comment: "Venue staff can't reconcile cash and it creates an audit risk. Use the help-desk UPI alternative." }) },

    // ── CR-017 Export attendees — DEFERRED (spec §10) ──
    { at: at(8, 9), as: "ravi", run: create(17, { title: "Export attendee list to Excel", description: "Organisers want an .xlsx export of attendees with check-in status.", reason: "They re-type the list into spreadsheets today.", type: "PERFECTIVE", priority: "MEDIUM", related: ["Registration"] }) },
    { at: at(6, 11), as: "karthik", run: evaluate(17, ["Registration", "User manual"], { effortDays: 2, riskLevel: "LOW", riskDescription: "Exports personal data; needs an access check.", impactSummary: "Export endpoint and a manual section.", testingNeeded: ["Only the event's organiser can export"], alternatives: ["CSV export"] }) },
    { at: at(4, 16), as: "vikram", run: async (ctx) => svc.decide(ctx, h.cr(17), { decision: "DEFER", comment: "Wait until the data-protection review of exports is done.", revisitDate: new Date(now.getTime() + 30 * 86_400_000) }) },

    // ── CR-018 Rate-limit login — APPROVED (no ECO yet) ──
    { at: at(7, 10), as: "asha", run: create(18, { title: "Rate-limit login attempts", description: "Lock an account for 15 minutes after 5 failed logins.", reason: "Credential-stuffing attempts seen in the logs.", type: "PREVENTIVE", priority: "HIGH", related: ["Auth"] }) },
    { at: at(5, 12), as: "karthik", run: evaluate(18, ["Auth", "DB schema", "Test plan"], { effortDays: 2, riskLevel: "MEDIUM", riskDescription: "A bug could lock out legitimate students.", impactSummary: "Failed-attempt counter on students; check in Auth.login; test cases.", testingNeeded: ["Lockout after 5 failures", "Counter resets on success"], alternatives: ["CAPTCHA after 3 failures"] }) },
    { at: at(1, 10), as: "vikram", run: async (ctx) => svc.decide(ctx, h.cr(18), { decision: "APPROVE", comment: "Approved. ECO after the sprint planning meeting." }) },

    // ── CR-019 Reminder time zone — IN_PROGRESS with a live lock ──
    { at: at(6, 9), as: "ravi", run: create(19, { title: "Fix reminder time zone bug", description: "Reminders for 9 am events arrive at 3:30 am — the job compares local time with UTC.", reason: "Students are woken up by reminders.", type: "CORRECTIVE", priority: "HIGH", related: ["Notification"] }) },
    { at: at(5, 15), as: "meera", run: evaluate(19, ["Notification", "Test plan"], { effortDays: 1, riskLevel: "LOW", riskDescription: "Scheduling only.", impactSummary: "Compare in UTC in sendReminders; add a test case.", testingNeeded: ["Reminder for a 9 am IST event fires at 9 am IST the day before"], alternatives: [] }) },
    { at: at(3, 11), as: "vikram", run: approveEco(19, "Approved — annoying for everyone.", [{ sci: "Notification", to: "meera", what: "Compare reminder times in UTC", days: 4 }, { sci: "Test plan", to: "karthik", what: "Add a time-zone reminder case", days: 2 }]) },
    {
      at: at(1, 14),
      as: "meera",
      run: async (ctx) => {
        const taskId = await h.task(19, "Notification");
        await svc.checkOut(ctx, taskId);
        const c = await h.content("Notification");
        await svc.saveWorkingCopy(ctx, taskId, c.replace("export async function sendReminders(now = new Date()) {", "export async function sendReminders(now = new Date()) {\n  // All event times are stored in UTC — compare in UTC, never local time.\n  now = new Date(now.toISOString());"));
      },
    },

    // ── CR-020 Event category filter — UNDER_EVALUATION ──
    { at: at(4, 10), as: "ravi", run: create(20, { title: "Filter events by category", description: "Add categories (tech, cultural, sports) and a filter on the events page.", reason: "The events page lists 60+ events during fest week.", type: "PERFECTIVE", priority: "MEDIUM", related: ["Event", "DB schema"] }) },
    { at: at(2, 11), as: "karthik", run: async (ctx) => svc.startEvaluation(ctx, h.cr(20)) },

    // ── CR-021 Replace SMS gateway — WITHDRAWN ──
    { at: at(3, 9), as: "asha", run: create(21, { title: "Replace SMS gateway", description: "Switch reminders from SMS to WhatsApp.", reason: "SMS costs.", type: "ADAPTIVE", priority: "LOW", related: ["Notification"] }) },
    { at: at(2, 16), as: "asha", run: async (ctx) => svc.withdraw(ctx, h.cr(21), "Superseded — the college is negotiating a cheaper SMS plan.") },

    // A comment thread on the waitlist CR
    { at: at(3, 17), as: "vikram", run: async (ctx) => void (await svc.addComment(ctx, h.cr(14), "Can the promotion be done without a new table? I'd like the CCA meeting to see both options.")) },
    { at: at(3, 18), as: "meera", run: async (ctx) => void (await svc.addComment(ctx, h.cr(14), "A table keeps the queue order auditable; a flag on registrations can't. Details in the impact summary.")) },
  ];

  // CR numbers continue from the Release 1.0 era.
  await prisma.keyCounter.upsert({ where: { projectId_scope: { projectId, scope: "CR" } }, create: { projectId, scope: "CR", value: 7 }, update: { value: 7 } });

  steps.sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const s of steps) {
    await prisma.$transaction(
      (tx) => s.run({ tx, projectId, user: { id: users[s.as]!.id, name: users[s.as]!.name }, actor: { id: users[s.as]!.id, roles: roles[s.as]! }, now: s.at }, h),
      { timeout: 20_000 },
    );
  }
  // Older notifications count as read so the bell shows only recent ones.
  await prisma.notification.updateMany({ where: { projectId, createdAt: { lt: at(2, 0) } }, data: { read: true } });
  return steps.length;
}
