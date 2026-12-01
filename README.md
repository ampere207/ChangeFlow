# ChangeFlow

**Software Configuration & Change Management** — a course project for *Software Project Management (22CS710)*.

ChangeFlow manages how a software project's artifacts change over time, following the Software Configuration Management (SCM) process from Pressman & Maxim, *Software Engineering: A Practitioner's Approach* (8th ed.), Unit 5 — plus the people, roles and communication side of Unit 1. It answers one question:

> *What changed, why, who approved it, what did it affect, and was it done correctly?*

![Landing page](docs/screenshots/landing.png)

| Dashboard | Change board |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Change board](docs/screenshots/board.png) |
| **Impact simulation** (a change to the SRS ripples to 9 items) | **Configuration audit** with automatic evidence |
| ![Dependency graph](docs/screenshots/graph.png) | ![Audit](docs/screenshots/audit.png) |
| **Version diff** (side by side, word-level) | **Version tree** with a variant and a baseline flag |
| ![Diff](docs/screenshots/diff.png) | ![Version tree](docs/screenshots/tree.png) |

- Source of truth: [`CHANGEFLOW_SPEC.md`](CHANGEFLOW_SPEC.md) · build plan and decisions: [`EXECUTION_PLAN.md`](EXECUTION_PLAN.md)

---

## Quick start

Prerequisites: **Node.js 20+** and **Docker** (for PostgreSQL).

```bash
cp .env.example .env            # then set AUTH_SECRET:  openssl rand -base64 32
npm install
docker compose up -d            # PostgreSQL 16 on host port 5433
npm run db:seed                 # applies migrations, then loads the CampusConnect demo
npm run dev                     # http://localhost:3000
```

Open the app and press **Try the demo**, or sign in with any demo account below (password **`demo1234`**, shown on the login page while `DEMO_MODE=true`). Admins can reload the demo any time from **Projects → Reload demo**.

| User | Role | Try this |
|---|---|---|
| Asha | Admin / PM | Everything; members & roles in **Settings**; force-release a lock (CR-019) |
| Ravi | Requester | Submit a change request (with AI on, a waitlist idea is flagged as a duplicate of CR-014) |
| Meera | Developer | She holds the lock on SCI-SRC-005 for CR-019 — open the editor and check it in |
| Karthik | Developer | Finish the evaluation of CR-020 or start CR-015; his ECO task on CR-019 is overdue |
| Neha | Reviewer | Review CR-013 (diff + approve / request changes) |
| Vikram | CCA | Decide CR-014 (approve & issue ECO); issue the ECO for CR-018; create a baseline |
| Sana | Auditor (SQA) | Audit CR-012 (the user manual is flagged for justification) |

### Environment

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL (Docker Compose publishes on **5433**, because 5432 is often taken by a local install) |
| `AUTH_SECRET` | Auth.js session secret |
| `AUTH_TRUST_HOST` | `true` for `next start` / self-hosting on localhost |
| `DEMO_MODE` | `true` shows demo accounts, enables *Try the demo* and *Load demo data* |
| `ANTHROPIC_API_KEY` | Optional — enables the AI drafts. **The app works fully without it.** |
| `ANTHROPIC_MODEL` | Model for AI drafts (default `claude-sonnet-5-5`) |

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:seed` | Apply migrations, recreate the CampusConnect demo (other projects untouched) |
| `npm run db:migrate` / `db:reset` | Prisma migrate dev / reset |
| `npm test` | Unit tests (Vitest) — `lib/core`, `lib/ai`, `lib/diff`, `lib/graph` |
| `npm run test:integration` | Service-level DB tests against `changeflow_test` (create it once: `docker exec changeflow-db createdb -U changeflow changeflow_test`) |
| `npm run test:e2e` | Playwright: the full change flow + WCAG A/AA checks on every main screen, both themes (builds and serves on port 3100; first run: `npx playwright install chromium`) |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |

---

## Architecture

```mermaid
flowchart TD
  UI["Pages & client components<br/>app/ · components/"] -->|server actions| A["lib/actions/*<br/>Zod · session · membership"]
  UI -->|fetch| R["app/api/ai/*<br/>rate limit · AIRecord log"]
  A --> S["lib/services/change-control.ts<br/>every CR / ECO / lock / audit change"]
  A --> C
  S --> C["lib/core/* (pure, unit-tested)<br/>workflow · permissions · impact · versioning · audit · stats · queue"]
  S --> DB[("PostgreSQL<br/>via Prisma")]
  A --> DB
  R --> AI["Anthropic API<br/>structured outputs"]
  Seed["prisma/seed.ts<br/>(replays CR lifecycles)"] --> S
  IT["tests/integration"] --> S
```

- **`lib/core/` is pure TypeScript** (no Prisma, no Next.js): the state machine, the role matrix, impact analysis (BFS + cycle detection), versioning, audit auto-checks, dashboard metrics and the "My queue" logic. All §11 test cases live in `lib/core/__tests__`.
- **`lib/services/change-control.ts`** is the only code that changes a change request, an ECO, a lock or an audit. Every function validates with `lib/core`, then writes the change, its `ActivityEvent` and its notifications in **one Prisma transaction**. Server actions, the demo seed and the integration tests all call it, so the seeded data obeys the same rules as the UI.
- **The server is the authority.** Each server action parses input with Zod, loads the caller's project roles and calls `can()` / `assertTransition()`; the UI only hides what the server would refuse.
- **Locks are atomic**: check-out is a conditional update (`WHERE checkedOutById IS NULL`), so two simultaneous check-outs can't both succeed — tested in `tests/integration`.
- **AI is advisory only**: `app/api/ai/*` never changes project state; it returns drafts that a person accepts or edits.

```
app/                 routes: landing, login, (app)/projects, (app)/p/[projectId]/…, api/ai/*, api/files/*
components/          ui/ (shadcn) · shell/ · sci/ · graph/ · changes/ · diff/ · baselines/ · dashboard/ · ai/ · landing/ · common/
lib/core/            pure domain logic + tests
lib/services/        change-control service layer
lib/actions/         server actions (thin wrappers)
lib/queries/         read models for pages
lib/ai/              Anthropic client, prompts, schemas, sanitizers
lib/diff/, lib/graph/  diff engine (jsdiff + Shiki tokens), dagre layout
prisma/              schema, migrations, seed (seed-data/)
tests/integration/   service tests against a real database
e2e/                 Playwright: change flow + accessibility
```

**Stack:** Next.js 15 (App Router, TypeScript strict) · PostgreSQL + Prisma 6 · Auth.js v5 (credentials, bcrypt) · Tailwind CSS v4 + shadcn/ui · Motion · React Flow + dagre · dnd-kit · jsdiff + Shiki · Recharts · Zod · Anthropic SDK · Vitest + Playwright.

---

## The SCM process, mapped to the syllabus

| Syllabus topic (Unit 5) | Where it lives in ChangeFlow | Code |
|---|---|---|
| **The SCM scenario** — who does what when something must change | Roles: requester → developer (evaluation) → CCA (decision, ECO) → developer (check-out/in) → reviewer → auditor; the lifecycle stepper on every CR | `lib/core/workflow.ts`, `lib/core/permissions.ts` |
| **Elements of a configuration management system** — component, process, construction and human elements | Items + repository (component), the change-control workflow (process), versions/variants and baselines (construction), roles, notifications and "My queue" (human) | `prisma/schema.prisma`, `lib/core/queue.ts` |
| **Baselines** | Named, immutable snapshots of (SCI, version); only reviewed items; optional major bump; compare two baselines; release notes; baseline audit | `lib/actions/baselines.ts`, `lib/core/baselines.ts` |
| **Software configuration items (SCIs)** | Registry of typed items (requirements, design, database, source, test, manual) with keys like `SCI-REQ-001`, owners, tags, attachments | `app/(app)/p/[projectId]/items` |
| **Dependencies and changes** | "A depends on B" links (derived from, implements, tests, uses, documents) with cycle prevention; dependency graph | `lib/core/impact.ts`, `lib/actions/dependencies.ts` |
| **SCM repository features** — versioning, dependency tracking, requirements tracing, configuration management, audit trails | Version history and diffs, dependency graph, CR ↔ version links, baselines, the activity log | `lib/actions/scis.ts`, `lib/queries/activity.ts` |
| **Identification** | Keys per type, item types, ownership, current version | `lib/keys.ts`, `lib/core/types.ts` |
| **Version control** | `major.minor` versions (1.9 → 1.10; release → 2.0), variants (branches), version tree, side-by-side/inline diffs, restore as a new version | `lib/core/versioning.ts`, `components/sci/version-tree.tsx`, `lib/diff/` |
| **Change control** | CR → evaluation (change report) → CCA decision → ECO → check-out (lock) → change → technical review → check-in; Kanban board | `lib/services/change-control.ts`, `components/changes/` |
| **Impact management** | Level-by-level impact (BFS over reverse dependencies) with paths; animated simulation; AI suggestions for what the graph can't see | `lib/core/impact.ts`, `components/graph/dependency-graph.tsx` |
| **Configuration audit** | Pressman's six audit questions with automatic evidence (ECO done, review exists, metadata recorded, impacted-but-untouched items) | `lib/core/audit.ts`, `components/changes/cr/audit-panel.tsx` |
| **Status reporting** (configuration status accounting) | Dashboard KPIs and charts, activity timeline, printable status report, notifications | `lib/core/stats.ts`, `app/(app)/p/[projectId]/{activity,reports}` |

**Unit 1 (the people):** roles per project (a user can hold several), enforced on the server; nobody may review or audit their own change; in-app notifications and comments carry the communication.

### Roles

| Role | Can |
|---|---|
| Admin / PM | Everything; manage members & roles; create projects; force-release locks |
| Requester | Submit and comment on change requests; withdraw their own |
| Developer | Register/edit draft SCIs; manage dependencies; evaluate CRs; check out/in items assigned on an ECO |
| Reviewer | Technical review of changed items (not their own) |
| CCA | Approve / reject / defer / reopen; issue ECOs; create baselines |
| Auditor (SQA) | Configuration audits (not of their own work); baseline audits |

---

## AI assistance (optional)

With `ANTHROPIC_API_KEY` set, five drafts become available:

1. **Impact suggestions** — items the dependency graph can't see (CR → Impact tab); the evaluator keeps or rejects each, and kept ones arrive pre-ticked in the change report.
2. **Change-report draft** — effort range, risk, impact summary, tests, alternatives (Evaluation tab).
3. **Release notes** — drafted from the CRs closed since the previous baseline; edited and saved on the baseline.
4. **Diff explainer** — summary, key changes and side effects to check (Compare tab, Review tab).
5. **Duplicate check** — open CRs asking for the same thing, while you type a new CR.

Every suggestion is a draft with an **AI-suggested** badge and a reason; nothing changes until a person with the right role accepts it. Every call is logged in `AIRecord` (and who accepted it). Calls use structured outputs (validated with Zod, one retry), a 30 s timeout, a per-user limit of 20 calls per 10 minutes, and Anthropic's server-side refusal fallback. Without a key the buttons are disabled with an explanation — everything else works by hand.

---

## Testing

| Suite | What it proves |
|---|---|
| Unit (`npm test`, 172 tests) | Every §11 case: impact levels and paths, cycle detection, version numbering, each workflow transition and its role/self-review rules, audit auto-checks, cycle time / approval rate / volatility; plus the AI runner, sanitizers, diff engine and queue |
| Integration (`npm run test:integration`, 13 tests) | Server-side enforcement against a real database: the full flow, wrong roles, invalid transitions, self-review/self-audit, **concurrent check-out race**, review rounds, audit rules, force release, withdraw |
| E2E (`npm run test:e2e`, 23 tests) | Ravi submits → Meera evaluates → Vikram approves & issues the ECO → Meera checks out, edits, checks in → Neha approves → Sana passes the audit → the CR is closed, in the activity feed and the next-release list; **axe WCAG 2.1 A/AA** on the landing page and all ten project screens in dark and light themes |

## Accessibility & responsiveness

Keyboard-operable Kanban (focus a card; Space picks up/drops, arrows move, Enter opens), focus rings, skip link, labelled controls, list alternatives for both graphs, table views for every chart, colour never the only signal (status chips carry dots + labels, chart colours validated for colour-blind readers), `prefers-reduced-motion` respected, light/dark themes with text colours ≥ 4.5:1. Desktop first (≥ 1280 px); the sidebar collapses automatically on tablets.

---

## Team ownership

| Member | Owns |
|---|---|
| Member 1 | Foundation: DB schema, auth, roles/permissions, app shell, design system, landing page |
| Member 2 | SCIs, versioning, version tree, diff viewer, baselines + diff explainer & release notes AI |
| Member 3 | Change control: workflow engine, CR pages, Kanban, ECO, check-out/in, reviews + evaluation-draft & duplicate-check AI |
| Member 4 | Dependency graph & impact analysis, audits, dashboard & reporting, activity log, notifications + impact-suggestion AI |

Git workflow: feature branches (`feature/<area>`), a teammate reviews each PR, and `npm test` must pass before merge — a small example of change control in itself.

---

*Process after Pressman & Maxim, Software Engineering: A Practitioner's Approach (8th ed.). Course: Software Project Management (22CS710).*
