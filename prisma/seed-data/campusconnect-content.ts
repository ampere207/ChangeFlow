/**
 * Version history for the CampusConnect demo SCIs (spec §10).
 * Each SCI lists its versions in order; `day` is days before "now" when the version was saved.
 * Content evolves version to version so diffs and the version tree look real.
 */
import type { CcSciId } from "../../lib/core/fixtures/campusconnect";

export interface SeedVersion {
  version: string;
  branch?: string;
  /** Parent version label; defaults to the previous main-line version. */
  parent?: string;
  author: "meera" | "karthik" | "asha";
  day: number;
  summary: string;
  content: string;
}

export interface SeedSci {
  id: CcSciId;
  owner: "meera" | "karthik" | "asha";
  description: string;
  tags: string[];
  versions: SeedVersion[];
}

// ─── Documents ──────────────────────────────────────────────────────────────

const srs10 = `# CampusConnect — Software Requirements Specification

## 1. Purpose
CampusConnect lets students discover college events, register for them and pay fees online.
Organisers create events and track attendance.

## 2. Users
- **Student** — browses events, registers, pays.
- **Organiser** — creates and manages events.
- **Admin** — manages organisers and venues.

## 3. Functional requirements
- FR-1 Students can sign up and log in with their college email.
- FR-2 Organisers can create an event with title, venue, date, capacity and fee.
- FR-3 Students can register for an event while seats are available.
- FR-4 Paid events require online payment before registration is confirmed.
- FR-5 Registered students receive a confirmation notification.

## 4. Non-functional requirements
- NFR-1 Pages load in under 2 seconds on campus Wi-Fi.
- NFR-2 Payment data is never stored by CampusConnect.
`;

const srs11 = srs10
  .replace(
    "- FR-5 Registered students receive a confirmation notification.",
    `- FR-5 Registered students receive a confirmation notification.
- FR-6 Students receive a reminder 24 hours before the event.
- FR-7 Organisers can download the attendee list.`,
  )
  .replace("- NFR-2 Payment data is never stored by CampusConnect.", "- NFR-2 Card data is never stored by CampusConnect (handled by the payment gateway).\n- NFR-3 The system supports 2,000 concurrent users during fest week.");

const srs12 = srs11.replace(
  "- FR-3 Students can register for an event while seats are available.",
  "- FR-3 Students can register for an event while seats are available; a student can hold at most one registration per event.",
);

const arch10 = `# CampusConnect — Architecture Design

## Overview
A three-tier web application: React front end, Node.js API, PostgreSQL database.

## Modules
| Module | Responsibility |
|---|---|
| Auth | Sign-up, login, sessions |
| Event | Event CRUD, capacity |
| Registration | Seat booking per student |
| Payment | Gateway integration |
| Notification | Email and in-app messages |

## Data flow
Student → Registration → (Payment) → Notification.
`;

const arch11 = arch10
  .replace("A three-tier web application: React front end, Node.js API, PostgreSQL database.", "A three-tier web application: React front end, Node.js (Express) API, PostgreSQL database.\nBackground jobs (reminders) run on a queue worker.")
  .replace("Student → Registration → (Payment) → Notification.", "Student → Registration → (Payment) → Notification.\nReminders: scheduler → Notification (24 h before an event).");

const arch12 = arch11 + `
## Deployment
Single region; API and worker run as separate containers behind a load balancer.
`;

// ─── Database ───────────────────────────────────────────────────────────────

const db10 = `-- CampusConnect database schema
CREATE TABLE students (
  id         SERIAL PRIMARY KEY,
  email      TEXT UNIQUE NOT NULL,
  name       TEXT NOT NULL
);

CREATE TABLE events (
  id         SERIAL PRIMARY KEY,
  title      TEXT NOT NULL,
  venue      TEXT NOT NULL,
  starts_at  TIMESTAMPTZ NOT NULL,
  capacity   INT NOT NULL,
  fee_paise  INT NOT NULL DEFAULT 0
);

CREATE TABLE registrations (
  id         SERIAL PRIMARY KEY,
  student_id INT REFERENCES students(id),
  event_id   INT REFERENCES events(id),
  created_at TIMESTAMPTZ DEFAULT now()
);
`;

const db11 = db10.replace(
  "  created_at TIMESTAMPTZ DEFAULT now()\n);",
  `  status     TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE payments (
  id              SERIAL PRIMARY KEY,
  registration_id INT REFERENCES registrations(id),
  gateway_ref     TEXT NOT NULL,
  amount_paise    INT NOT NULL,
  paid_at         TIMESTAMPTZ
);`,
);

const db12 = db11
  .replace("  email      TEXT UNIQUE NOT NULL,", "  email      TEXT UNIQUE NOT NULL,\n  password_hash TEXT NOT NULL,")
  .replace("CREATE TABLE payments (", "CREATE INDEX registrations_event_idx ON registrations(event_id);\n\nCREATE TABLE payments (");

// ─── Source ─────────────────────────────────────────────────────────────────

const auth10 = `// auth.ts — sign-up and login
import bcrypt from "bcryptjs";
import { db } from "./db";

export async function signUp(email: string, name: string, password: string) {
  if (!email.endsWith("@college.edu")) throw new Error("Use your college email");
  const hash = await bcrypt.hash(password, 10);
  return db.students.insert({ email, name, password_hash: hash });
}

export async function login(email: string, password: string) {
  const student = await db.students.findByEmail(email);
  if (!student) return null;
  const ok = await bcrypt.compare(password, student.password_hash);
  return ok ? student : null;
}
`;

const auth11 = auth10.replace(
  'export async function login(email: string, password: string) {\n  const student = await db.students.findByEmail(email);',
  'export async function login(email: string, password: string) {\n  const student = await db.students.findByEmail(email.trim().toLowerCase());',
) + `
export function requireStudent(session: { studentId?: number } | null) {
  if (!session?.studentId) throw new Error("Please log in");
  return session.studentId;
}
`;

const event10 = `// event.ts — event management
import { db } from "./db";

export interface EventInput {
  title: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  feePaise: number;
}

export async function createEvent(input: EventInput) {
  if (input.capacity <= 0) throw new Error("Capacity must be positive");
  return db.events.insert(input);
}

export async function listUpcoming() {
  return db.events.where("starts_at > now()").orderBy("starts_at");
}
`;

const event11 = event10 + `
export async function seatsTaken(eventId: number) {
  return db.registrations.count({ event_id: eventId, status: "CONFIRMED" });
}
`;

const event12 = event11.replace(
  'export async function listUpcoming() {\n  return db.events.where("starts_at > now()").orderBy("starts_at");\n}',
  'export async function listUpcoming(limit = 50) {\n  return db.events.where("starts_at > now()").orderBy("starts_at").limit(limit);\n}',
);

const event12mobile = event11.replace(
  'export async function listUpcoming() {\n  return db.events.where("starts_at > now()").orderBy("starts_at");\n}',
  `export async function listUpcoming() {
  // Mobile variant: smaller pages and only the fields the app card needs
  return db.events
    .select("id", "title", "venue", "starts_at")
    .where("starts_at > now()")
    .orderBy("starts_at")
    .limit(20);
}`,
);

const reg10 = `// registration.ts — seat booking
import { db } from "./db";
import { seatsTaken } from "./event";
import { requireStudent } from "./auth";

export async function register(session: { studentId?: number } | null, eventId: number) {
  const studentId = requireStudent(session);
  const event = await db.events.find(eventId);
  if (!event) throw new Error("Event not found");
  if ((await seatsTaken(eventId)) >= event.capacity) throw new Error("Event is full");
  return db.registrations.insert({ student_id: studentId, event_id: eventId, status: "PENDING" });
}
`;

const reg11 = reg10.replace(
  'export async function register(',
  `export async function cancel(registrationId: number) {
  return db.registrations.update(registrationId, { status: "CANCELLED" });
}

export async function register(`,
);

const reg12 = reg11.replace(
  '  return db.registrations.insert({ student_id: studentId, event_id: eventId, status: "PENDING" });',
  `  const status = event.feePaise > 0 ? "PENDING" : "CONFIRMED";
  return db.registrations.insert({ student_id: studentId, event_id: eventId, status });`,
);

const pay10 = `// payment.ts — payment gateway integration
import { db } from "./db";
import { gateway } from "./gateway-sdk";

export async function startPayment(registrationId: number) {
  const reg = await db.registrations.find(registrationId);
  const event = await db.events.find(reg.event_id);
  const order = await gateway.createOrder({ amount: event.feePaise, receipt: \`reg-\${registrationId}\` });
  return { orderId: order.id, amount: event.feePaise };
}

export async function confirmPayment(registrationId: number, gatewayRef: string) {
  await db.payments.insert({ registration_id: registrationId, gateway_ref: gatewayRef });
  return db.registrations.update(registrationId, { status: "CONFIRMED" });
}
`;

const pay11 = pay10.replace(
  'export async function confirmPayment(registrationId: number, gatewayRef: string) {\n  await db.payments.insert',
  'export async function confirmPayment(registrationId: number, gatewayRef: string, signature: string) {\n  if (!gateway.verifySignature(gatewayRef, signature)) throw new Error("Payment signature mismatch");\n  await db.payments.insert',
);

const notif10 = `// notification.ts — email and in-app messages
import { mailer } from "./mailer";
import { db } from "./db";

export async function sendConfirmation(registrationId: number) {
  const reg = await db.registrations.find(registrationId);
  const student = await db.students.find(reg.student_id);
  const event = await db.events.find(reg.event_id);
  await mailer.send(student.email, \`You're registered for \${event.title}\`, \`See you at \${event.venue}!\`);
}
`;

const notif11 = notif10 + `
export async function sendReminders(now = new Date()) {
  const soon = await db.events.startingBetween(now, new Date(now.getTime() + 24 * 3600 * 1000));
  for (const event of soon) {
    for (const reg of await db.registrations.confirmedFor(event.id)) {
      const student = await db.students.find(reg.student_id);
      await mailer.send(student.email, \`Reminder: \${event.title} is tomorrow\`, event.venue);
    }
  }
}
`;

// ─── Test & manual ──────────────────────────────────────────────────────────

const test10 = `# CampusConnect — Test Plan

## Scope
Functional tests for FR-1 … FR-5 and smoke tests for NFR-1.

## Test cases
| ID | Requirement | Case | Expected |
|---|---|---|---|
| TC-01 | FR-1 | Sign up with a non-college email | Rejected |
| TC-02 | FR-2 | Create event with capacity 0 | Rejected |
| TC-03 | FR-3 | Register when seats remain | Registration created |
| TC-04 | FR-3 | Register when full | "Event is full" |
| TC-05 | FR-4 | Pay for a paid event | Registration confirmed |
`;

const test11 = test10 + `| TC-06 | FR-5 | Confirmation email after registering | Email sent |
| TC-07 | FR-6 | Reminder 24 h before an event | Email sent once |
`;

const test12 = test11
  .replace("Functional tests for FR-1 … FR-5 and smoke tests for NFR-1.", "Functional tests for FR-1 … FR-7, smoke tests for NFR-1 and a load test for NFR-3.")
  .concat(`| TC-08 | FR-4 | Tampered payment signature | Rejected, registration stays PENDING |
| TC-09 | NFR-3 | 2,000 concurrent registrations | p95 < 2 s, no overbooking |
`);

const man10 = `# CampusConnect — User Manual

## Getting started
1. Open CampusConnect and sign up with your college email.
2. Browse **Upcoming events** on the home page.

## Registering for an event
Open an event and press **Register**. Paid events take you to the payment page.
`;

const man11 = man10 + `
## Payments
We accept UPI, cards and net banking through our payment partner. Your card details are never stored by CampusConnect.

## Getting help
Write to campusconnect-help@college.edu.
`;

// ─── Assembly ───────────────────────────────────────────────────────────────

export const CC_CONTENT: SeedSci[] = [
  {
    id: "SRS",
    owner: "asha",
    description: "What CampusConnect must do: users, functional and non-functional requirements.",
    tags: ["requirements", "srs"],
    versions: [
      { version: "1.0", author: "asha", day: 44, summary: "Initial requirements from stakeholder workshop", content: srs10 },
      { version: "1.1", author: "asha", day: 42, summary: "Add reminders, attendee export and load requirement", content: srs11 },
      { version: "1.2", author: "meera", day: 40, summary: "Clarify one registration per student per event", content: srs12 },
    ],
  },
  {
    id: "Architecture",
    owner: "meera",
    description: "Module breakdown, data flow and deployment of CampusConnect.",
    tags: ["design", "architecture"],
    versions: [
      { version: "1.0", author: "meera", day: 43, summary: "Initial three-tier architecture", content: arch10 },
      { version: "1.1", author: "meera", day: 41, summary: "Add queue worker for reminders", content: arch11 },
      { version: "1.2", author: "meera", day: 40, summary: "Document deployment topology", content: arch12 },
    ],
  },
  {
    id: "DB schema",
    owner: "meera",
    description: "PostgreSQL schema for students, events, registrations and payments.",
    tags: ["database", "sql"],
    versions: [
      { version: "1.0", author: "meera", day: 37, summary: "Core tables", content: db10 },
      { version: "1.1", author: "meera", day: 34, summary: "Add registration status and payments table", content: db11 },
      { version: "1.2", author: "karthik", day: 31, summary: "Store password hash; index registrations by event", content: db12 },
    ],
  },
  {
    id: "Auth",
    owner: "karthik",
    description: "Sign-up, login and session checks.",
    tags: ["backend", "security"],
    versions: [
      { version: "1.0", author: "karthik", day: 35, summary: "Sign-up and login with bcrypt", content: auth10 },
      { version: "1.1", author: "karthik", day: 29, summary: "Normalise emails; add requireStudent guard", content: auth11 },
    ],
  },
  {
    id: "Event",
    owner: "meera",
    description: "Event creation, listing and capacity.",
    tags: ["backend"],
    versions: [
      { version: "1.0", author: "meera", day: 35, summary: "Create and list events", content: event10 },
      { version: "1.1", author: "meera", day: 32, summary: "Count confirmed seats", content: event11 },
      { version: "1.2", author: "meera", day: 28, summary: "Paginate upcoming events", content: event12 },
      { version: "1.2", branch: "mobile-variant", parent: "1.1", author: "karthik", day: 27, summary: "Lightweight listing for the mobile app", content: event12mobile },
    ],
  },
  {
    id: "Registration",
    owner: "karthik",
    description: "Seat booking, cancellation and registration status.",
    tags: ["backend"],
    versions: [
      { version: "1.0", author: "karthik", day: 33, summary: "Register with capacity check", content: reg10 },
      { version: "1.1", author: "karthik", day: 30, summary: "Allow cancelling a registration", content: reg11 },
      { version: "1.2", author: "meera", day: 27, summary: "Free events confirm immediately", content: reg12 },
    ],
  },
  {
    id: "Payment",
    owner: "karthik",
    description: "Payment gateway orders and confirmation.",
    tags: ["backend", "payments"],
    versions: [
      { version: "1.0", author: "karthik", day: 31, summary: "Gateway order and confirmation", content: pay10 },
      { version: "1.1", author: "karthik", day: 27, summary: "Verify gateway signature before confirming", content: pay11 },
    ],
  },
  {
    id: "Notification",
    owner: "meera",
    description: "Confirmation emails and event reminders.",
    tags: ["backend", "email"],
    versions: [
      { version: "1.0", author: "meera", day: 30, summary: "Registration confirmation email", content: notif10 },
      { version: "1.1", author: "meera", day: 27, summary: "24-hour reminders", content: notif11 },
    ],
  },
  {
    id: "Test plan",
    owner: "karthik",
    description: "Functional, smoke and load test cases mapped to requirements.",
    tags: ["testing"],
    versions: [
      { version: "1.0", author: "karthik", day: 32, summary: "Initial functional cases", content: test10 },
      { version: "1.1", author: "karthik", day: 29, summary: "Cases for notifications and reminders", content: test11 },
      { version: "1.2", author: "meera", day: 26, summary: "Payment tampering and load test", content: test12 },
    ],
  },
  {
    id: "User manual",
    owner: "asha",
    description: "How students use CampusConnect.",
    tags: ["docs"],
    versions: [
      { version: "1.0", author: "asha", day: 30, summary: "Getting started and registration", content: man10 },
      { version: "1.1", author: "asha", day: 26, summary: "Payments and help sections", content: man11 },
    ],
  },
];

/** Baselines (spec §10): items are frozen at the latest main-line version saved before `day`. */
export const CC_BASELINES = [
  {
    name: "Requirements Baseline 1.0",
    description: "Agreed requirements and architecture after the stakeholder workshop.",
    day: 39,
    items: ["SRS", "Architecture"] as CcSciId[],
  },
  {
    name: "Release 1.0",
    description: "First release of CampusConnect to students.",
    day: 25,
    items: ["SRS", "Architecture", "DB schema", "Auth", "Event", "Registration", "Payment", "Notification", "Test plan", "User manual"] as CcSciId[],
  },
];
