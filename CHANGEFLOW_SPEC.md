# ChangeFlow — Software Configuration & Change Management System
### Software Project Management (22CS710) course project — full build specification for Claude Code

> **Instructions for Claude Code:** This file is the single source of truth for the project. Read it fully before writing code. Build in the phases listed in §12, one phase at a time, and stop at the end of each phase so the team can review. All workflow rules (§5.4) must be enforced **on the server**, not just hidden in the UI. Pure logic (state machine, impact analysis, versioning, dashboard metrics) lives in `lib/core/*` with unit tests from §11. AI features (§6) only *suggest* — a human with the right role must confirm before anything changes.

---

## 1. Overview

**ChangeFlow** is a web application that manages how a software project's artifacts change over time, following the Software Configuration Management (SCM) process from Pressman & Maxim, *Software Engineering: A Practitioner's Approach* (8th ed.), Unit 5 of the syllabus — plus the people/roles and communication side of Unit 1.

**Problem statement:** In student and small-company projects, changes to requirements, designs and code happen informally — over chat, without approval, without knowing what else they break, and without a record. This causes lost work, inconsistent documents, regressions, and "who changed this and why?" confusion. ChangeFlow brings the formal SCM process — configuration items, baselines, version control, change control, impact analysis, configuration audits and status reporting — into one easy-to-use tool, with an AI assistant for impact analysis and documentation.

**Core question the app answers:** *What changed, why, who approved it, what did it affect, and was it done correctly?*

**Core flow (the app must make this visible):**
Register SCIs → Baseline → Change Request → Impact analysis → Evaluate → CCA decision → ECO → Check-out → Change → Review → Check-in (new version) → Audit → Close → Release (new baseline) → Status report.

---

## 2. Tech stack

| Concern | Choice |
|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript (strict)**, Server Actions + route handlers |
| Database | **PostgreSQL** via **Prisma** (local: Docker Compose; hosted: Neon free tier) |
| Auth | **Auth.js (NextAuth v5)** credentials provider, passwords hashed with bcrypt, role stored on user |
| Styling | **Tailwind CSS v4** + **shadcn/ui**, customised to §9 |
| Animation | **Framer Motion** (`motion`) |
| Graphs | **React Flow** (`@xyflow/react`) + **dagre** layout — dependency graph, version tree, workflow diagram |
| Drag & drop | **dnd-kit** (Kanban board) |
| Diff | `diff` (jsdiff) for line/word diffs; custom side-by-side + inline viewer |
| Editor | Markdown editor (`@uiw/react-md-editor` or textarea + preview); code SCIs highlighted with **Shiki** |
| Charts | **Recharts** |
| Validation | **Zod** everywhere (forms, server actions, AI output) |
| Icons | lucide-react |
| AI | **Anthropic SDK** (`@anthropic-ai/sdk`), server-side only |
| Tests | **Vitest** (core logic) + **Playwright** (one happy-path E2E of the full change flow) |
| Fonts | **Manrope** (headings), **Inter** (UI/body), **JetBrains Mono** (IDs, versions, diffs, code) via `next/font/google` |

`.env.example`:
```
DATABASE_URL=postgresql://changeflow:changeflow@localhost:5432/changeflow
AUTH_SECRET=
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-5-5
```
Provide `docker-compose.yml` for Postgres and `npm run db:seed` for demo data (§10). **The app must work fully without an AI key** — AI buttons are disabled with a tooltip. `GET /api/ai/status` → `{ enabled }`.

---

## 3. Folder structure

```
app/
  page.tsx                         # Landing page (animated)
  login/page.tsx
  (app)/layout.tsx                 # App shell: sidebar + top bar + notifications
  (app)/projects/page.tsx
  (app)/p/[projectId]/page.tsx                 # Dashboard / status reporting
  (app)/p/[projectId]/items/page.tsx           # SCI registry
  (app)/p/[projectId]/items/[sciId]/page.tsx   # SCI detail: content, versions, tree, diff, dependencies
  (app)/p/[projectId]/graph/page.tsx           # Dependency graph + impact explorer
  (app)/p/[projectId]/baselines/page.tsx
  (app)/p/[projectId]/baselines/[id]/page.tsx  # Baseline contents, compare baselines, release notes
  (app)/p/[projectId]/changes/page.tsx         # Change board (Kanban) + list view
  (app)/p/[projectId]/changes/new/page.tsx
  (app)/p/[projectId]/changes/[crId]/page.tsx  # Full change request lifecycle page
  (app)/p/[projectId]/audits/page.tsx
  (app)/p/[projectId]/activity/page.tsx        # Configuration status report / audit trail
  (app)/p/[projectId]/reports/page.tsx         # Printable status report
  (app)/p/[projectId]/settings/page.tsx        # Members & roles
  api/ai/*/route.ts
lib/
  core/workflow.ts  impact.ts  versioning.ts  stats.ts  audit.ts  permissions.ts
  core/__tests__/*.test.ts
  db.ts  auth.ts  actions/*.ts  ai/{client,prompts,schemas}.ts
prisma/schema.prisma  prisma/seed.ts
components/ ui/ shell/ sci/ graph/ changes/ diff/ baselines/ dashboard/ landing/ common/
e2e/change-flow.spec.ts
```

---

## 4. Roles & permissions (Unit 1: the people)

| Role | Can do |
|---|---|
| **Admin / Project Manager** | Everything; manage members & roles; create projects |
| **Requester** (client, tester, any member) | Submit change requests; comment; view everything |
| **Developer** | Register/edit draft SCIs; evaluate CRs; check out/check in SCIs assigned via ECO; request review |
| **Reviewer** | Perform technical reviews of changed SCIs (approve / request changes) |
| **CCA** (Change Control Authority) | Approve / reject / defer evaluated CRs; issue ECOs; create baselines |
| **Auditor (SQA)** | Perform configuration audits; close CRs |

A user can hold multiple roles **per project** (`ProjectMember.roles[]`). A user may not review or audit their own change (enforce). Implement checks in `lib/core/permissions.ts` (`can(user, action, resource)`) and call it in every server action. The UI hides unavailable actions but the server is the authority.

---

## 5. Features

### 5.1 Software Configuration Items (SCIs)
- Fields: key (auto, e.g. `SCI-REQ-001`, prefix by type), name, type (`REQUIREMENTS`, `DESIGN`, `DATABASE`, `SOURCE`, `TEST`, `MANUAL`, `OTHER`), description, owner, status (`DRAFT`, `UNDER_REVIEW`, `BASELINED`, `CHECKED_OUT`), current version, tags.
- Content stored as text (markdown for documents, code for source). Optional file attachments (store in `/uploads` locally; keep the abstraction swappable).
- **Registry page:** filterable/sortable table + card view; type icons; status chips; "last changed" relative time; owner avatar.
- Draft SCIs can be edited freely by owner/developers. **Baselined SCIs are read-only** — changing them requires an approved change (5.4). Show a lock icon and explanation.

### 5.2 Version control
- Each SCI has versions `major.minor` (start `1.0`). Each check-in creates a new **minor** version (`1.9 → 1.10`, not `2.0`). Creating a release baseline may bump selected SCIs to the next **major** (`1.4 → 2.0`) — optional checkbox.
- Each version stores: content snapshot, author, timestamp, change summary, linked CR/ECO, parent version, optional **branch/variant** name (e.g. "mobile-variant").
- **Version tree** (React Flow + dagre): nodes = versions, edges = parent → child, branches visually separated, baselined versions marked with a ring/flag. Animated draw-in.
- **Compare** any two versions: side-by-side and inline diff (line-level with word-level highlights), stats (+added / −removed lines). Syntax highlighting for source SCIs.
- **Restore** an old version = creates a new version with old content (never rewrites history), only via an approved change if baselined.

### 5.3 Baselines
- A baseline = named, immutable snapshot of a set of `(SCI, version)` pairs, e.g. "Requirements Baseline 1.0", "Release 1.0". Fields: name, description, created by (CCA), created at, items.
- Creating a baseline: choose SCIs (must all be reviewed — no `DRAFT`/`CHECKED_OUT`), confirm → SCIs become `BASELINED`.
- **Compare two baselines:** list of SCIs added / removed / changed (with version jumps) and the CRs that caused each change.
- **Release notes** for a baseline: list of closed CRs since the previous baseline (+ AI-written notes, §6.3).
- Timeline view of all baselines.

### 5.4 Change control (the core)
Change Request (CR) fields: number (`CR-014`), title, description, reason/justification, type (`CORRECTIVE` bug fix / `ADAPTIVE` environment change / `PERFECTIVE` enhancement / `PREVENTIVE`), priority (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), requester, related SCIs (requester's guess), attachments, comments thread.

**State machine (`lib/core/workflow.ts`):**
```
SUBMITTED ──(dev starts evaluation)──► UNDER_EVALUATION ──(dev submits change report)──► PENDING_DECISION
PENDING_DECISION ──CCA approve──► APPROVED ──CCA issues ECO──► IN_PROGRESS
PENDING_DECISION ──CCA reject (reason required)──► REJECTED (terminal; requester notified)
PENDING_DECISION ──CCA defer (reason + revisit date)──► DEFERRED ──CCA reopen──► PENDING_DECISION
IN_PROGRESS ──all ECO SCIs checked in──► IN_REVIEW
IN_REVIEW ──reviewer approves all──► AUDIT
IN_REVIEW ──reviewer requests changes──► IN_PROGRESS
AUDIT ──auditor passes──► CLOSED (terminal)
AUDIT ──auditor fails (findings required)──► IN_PROGRESS
Any non-terminal ──requester/admin withdraw──► WITHDRAWN (terminal)
```
Each transition: allowed roles, required fields, side-effects, and an `ActivityEvent` record. Expose `getAllowedTransitions(cr, user)`; reject invalid transitions server-side with a clear error.

**Evaluation (change report)** by a developer: affected SCIs (confirmed list, starting from impact analysis 5.5), estimated effort (person-days), risk level (low/med/high) + description, impact summary, testing needed, alternatives considered.

**CCA decision:** approve / reject / defer, with comment; decision record shows who/when.

**Engineering Change Order (ECO):** generated on approval: per affected SCI → assigned developer, description of the required change, due date. ECO status rolls up from its SCI tasks.

**Access & synchronization control (check-out / check-in):**
- A developer assigned on an ECO can **check out** that SCI → SCI becomes `CHECKED_OUT`, locked to that developer (others see "Locked by Riya since 10:42"). Only one check-out per SCI at a time.
- Edit in the built-in editor (working copy saved as draft, not a version yet).
- **Check in** with a change summary → new version created, linked to CR/ECO, lock released.
- Admin can force-release a lock (logged).

**Technical review:** reviewer sees each changed SCI's diff (previous version vs new version), comments per SCI, approves or requests changes.

**Change board (Kanban):** columns = states; cards show CR number, title, type, priority colour, requester avatar, affected SCI count, age. Drag a card to a column = attempt that transition (opens the required form; invalid drops snap back with a toast). List view with filters as an alternative.

**CR detail page:** header with status + a horizontal **lifecycle stepper** (animated progress through the states), tabs: Overview, Impact, Evaluation, Decision, ECO & Work, Review, Audit, Activity.

### 5.5 Impact analysis
- **Dependencies** between SCIs: "A depends on B" (changing B may impact A). Types: `DERIVED_FROM`, `IMPLEMENTS`, `TESTS`, `USES`, `DOCUMENTS`. Prevent cycles (validate on create; show the cycle).
- **Impact algorithm** (`lib/core/impact.ts`): BFS over reverse dependency edges from the changed SCIs; return each impacted SCI with its **level** (1 = direct, 2+ = indirect), the path that reaches it, and counts per level. Option to limit depth.
- **Dependency graph page:** React Flow graph, nodes coloured by SCI type with status badges, edges labelled by type. Select one or more SCIs → **"Simulate change"** → impact ripples out level by level (animated: level 1 lights up, then level 2, …), with a side panel listing impacted SCIs by level and paths.
- On a CR, the impact tab runs this automatically from the related SCIs, merges AI suggestions (§6.1), and the evaluator confirms the final affected list.

### 5.6 Configuration audit
For each CR in `AUDIT`, the auditor fills a checklist (yes / no / N/A + note), based on Pressman's audit questions:
1. Was the change described in the ECO made, and were any extra, unapproved modifications included?
2. Was a technical review carried out?
3. Was the defined process followed and were standards applied?
4. Is the change clearly marked in the SCI (version, date, author recorded; attributes updated)?
5. Were SCM procedures for recording and reporting the change followed?
6. Were all related SCIs (from the impact analysis) updated as needed?
- The tool **auto-checks** what it can and pre-fills with evidence: (1) versions exist for every ECO SCI and no other SCI changed under this CR; (2) a review approval exists; (4) version metadata present; (6) compares impacted SCIs vs SCIs actually changed and lists any impacted-but-untouched SCIs for the auditor to justify. Logic in `lib/core/audit.ts`.
- Pass → CR `CLOSED`. Fail → findings required, back to `IN_PROGRESS`.
- Audits page: list of all audits with results; also a **baseline audit** (verify every SCI in a baseline is reviewed and has no open CR).

### 5.7 Status reporting (configuration status accounting)
- **Dashboard** (animated KPI cards + charts):
  - CRs by status (donut), by type and priority (bars), opened vs closed per week (line).
  - **Average cycle time** (submitted → closed) and **average decision time** (submitted → CCA decision), in days.
  - **Approval rate** = approved / (approved + rejected).
  - **Change volatility:** versions per SCI in the last 30 days; top 5 most-changed SCIs flagged as "unstable".
  - Locked SCIs right now, overdue ECO tasks, CRs waiting on *me* (role-aware "My queue").
  - Next release: CRs closed since last baseline.
- **Activity / audit trail page:** every event (what happened, who did it, when, what else was affected) — filterable timeline with icons; this is the "configuration status report" in Pressman's terms.
- **Printable status report** for a date range (print → Save as PDF).
- **Notifications:** in-app bell (new CR assigned, decision made, review requested, audit pending, lock released). Mark read.

### 5.8 Projects & members
Create projects; invite existing users by email (simple: admin creates user accounts; no email sending required); assign roles per project. Project switcher in sidebar.

---

## 6. AI features

All calls via `app/api/ai/*` with `@anthropic-ai/sdk`, model from env. Use **tool use with `input_schema` + forced `tool_choice`** for structured JSON, validate with Zod, retry once on invalid output. Prompts in `lib/ai/prompts.ts`. In-memory per-user rate limit (20 / 10 min), 30 s timeout.

**Golden rules:** AI never changes state by itself. Its output is a **draft with an "AI-suggested" badge** (violet sparkle) that a human with the right role edits/accepts. Each suggestion includes a `reason`. Shimmer while loading; suggestions animate in.

1. **Impact suggestion** — `POST /api/ai/impact-suggest`. Input: CR title/description/type, list of SCIs (key, name, type, description), dependency edges, graph-based impact result. Output: `{ suggestions: { sciKey, confidence: 'high'|'medium'|'low', reason }[], missedByGraph: string[] }` — highlights SCIs the dependency graph didn't catch (e.g. the user manual). Shown on the CR Impact tab; evaluator accepts/rejects each.
2. **Evaluation draft** — `POST /api/ai/evaluation-draft`. Input: CR + confirmed affected SCIs + their latest content excerpts (truncate). Output: `{ effortPersonDays: { low, likely, high }, riskLevel, riskDescription, impactSummary, testingNeeded: string[], alternatives: string[] }`. Fills the evaluation form as an editable draft.
3. **Release notes** — `POST /api/ai/release-notes`. Input: closed CRs between two baselines (title, type, summary, affected SCIs). Output: `{ title, highlights: string[], sections: { heading: 'New features'|'Improvements'|'Bug fixes'|'Other', items: string[] }[] }`. Editable; saved on the baseline.
4. **Diff explainer** — `POST /api/ai/diff-summary`. Input: SCI type, the two versions' unified diff (truncate large diffs). Output: `{ summary, keyChanges: string[], possibleSideEffects: string[] }`. Shown above the diff viewer; also offered to reviewers.
5. **Duplicate CR check** (bonus) — on the new-CR form, after the title/description is typed (debounced), `POST /api/ai/similar-crs` returns up to 3 existing open CRs that look like duplicates with reasons; the requester can link instead of creating a new one.

---

## 7. Data model (Prisma, summary)

```
User { id, name, email (unique), passwordHash, avatarColor, createdAt }
Project { id, name, description, createdAt }
ProjectMember { id, projectId, userId, roles Role[] }        // Role = ADMIN|REQUESTER|DEVELOPER|REVIEWER|CCA|AUDITOR
SCI { id, projectId, key (unique per project), name, type, description, ownerId, status,
      currentVersionId?, checkedOutById?, checkedOutAt?, workingCopy?, tags String[], createdAt }
SCIVersion { id, sciId, version ("1.4"), major Int, minor Int, branch?, content, changeSummary,
             authorId, parentVersionId?, crId?, ecoTaskId?, createdAt }
Dependency { id, fromSciId (dependent), toSciId (depends on), type, createdAt }   // unique(from,to)
Baseline { id, projectId, name, description, createdById, createdAt, releaseNotes Json? }
BaselineItem { id, baselineId, sciId, versionId }
ChangeRequest { id, projectId, number Int, title, description, reason, type, priority, status,
                requesterId, relatedSciIds String[], createdAt, updatedAt, closedAt? }
Evaluation { id, crId (unique), evaluatorId, affectedSciIds String[], effortDays Float, riskLevel,
             riskDescription, impactSummary, testingNeeded String[], alternatives String[], aiAssisted Bool, createdAt }
Decision { id, crId, deciderId, decision (APPROVE|REJECT|DEFER), comment, revisitDate?, createdAt }
ECO { id, crId (unique), issuedById, createdAt }
ECOTask { id, ecoId, sciId, assigneeId, description, dueDate, status (TODO|CHECKED_OUT|CHECKED_IN), newVersionId? }
Review { id, crId, sciId, versionId, reviewerId, verdict (APPROVED|CHANGES_REQUESTED), comment, createdAt }
Audit { id, crId?, baselineId?, auditorId, answers Json, autoChecks Json, result (PASS|FAIL), findings?, createdAt }
Comment { id, crId, authorId, body, createdAt }
ActivityEvent { id, projectId, actorId, type, entityType, entityId, summary, meta Json, createdAt }
Notification { id, userId, projectId, type, title, link, read Bool, createdAt }
AIRecord { id, projectId, kind, input Json, output Json, acceptedById?, createdAt }   // traceability of AI use
```
All multi-step operations (check-in, approve + ECO, create baseline) run in **Prisma transactions**.

---

## 8. Validation & UX rules
- Optimistic UI where safe, but lock operations (check-out) must be atomic (conditional update `where checkedOutById = null`) to avoid two people checking out at once.
- Every destructive or state-changing action shows a confirmation with a short explanation of the consequence ("This freezes 6 SCIs. Future edits will need a change request.").
- Empty states: icon + one sentence + action ("Register your first SCI" / "Load demo data").
- `Ctrl/Cmd+K` command palette: jump to any SCI/CR by key, run actions.
- Relative times with exact time on hover; all IDs/versions in JetBrains Mono.
- Responsive: desktop first (≥1280px), usable on tablet.
- Accessibility: WCAG AA, keyboard-operable Kanban (dnd-kit keyboard sensor), focus rings, aria labels; graphs have a list alternative.

---

## 9. Design system — "calm control room"

### Personality
Precise, trustworthy, auditable — feels like a modern dev tool (GitHub, Linear, Vercel). Distinct look from a typical blue SaaS: **graphite + jade**, with violet reserved for AI.

### Typography
- **Manrope** for headings (600–700, tracking −0.02em), **Inter** for UI/body, **JetBrains Mono** for keys (`CR-014`, `SCI-DES-002`), versions (`v1.4`), diffs and code. Tabular numbers on all stats.
- Scale: display 56/60 · h1 30/38 · h2 22/30 · h3 17/26 · body 14/22 · small 12/16 · KPI 34/40.

### Colour tokens
Dark (default):
```
--bg:#0D0F12  --surface:#15181D  --surface-2:#1C2027  --border:#2A2F38  --text:#E8EAED  --muted:#9097A3
```
Light:
```
--bg:#F7F7F5  --surface:#FFFFFF  --surface-2:#F1F1EE  --border:#E4E4E0  --text:#111418  --muted:#5E6570
```
Brand & semantic:
```
--primary:#12B886  (jade — primary actions, focus)     --primary-hover:#0FA678
--ai:#7C5CFF       (violet — AI only)                   --warning:#F59E0B  --danger:#F43F5E  --info:#38BDF8
```
Workflow state colours (chips, Kanban column headers, stepper): Submitted `#64748B` · Under evaluation `#38BDF8` · Pending decision `#F59E0B` · Approved `#12B886` · Deferred `#A78BFA` · Rejected `#F43F5E` · In progress `#6366F1` · In review `#EC4899` · Audit `#14B8A6` · Closed `#22C55E` · Withdrawn `#475569`.
SCI type colours (graph nodes, icons): Requirements `#38BDF8` · Design `#A78BFA` · Database `#F59E0B` · Source `#12B886` · Test `#EC4899` · Manual `#94A3B8`.
Diff: added bg `rgba(18,184,134,0.14)`, removed bg `rgba(244,63,94,0.14)`, word highlights stronger (0.32).
Cards: radius 12px, 1px border, subtle inner top highlight in dark mode. Subtle dot-grid background on graph canvases.

### Motion (Framer Motion)
- Page transitions: fade + 6px rise, 220ms.
- Staggered card/row entrance (35ms).
- **Kanban:** cards lift with shadow on drag, columns highlight valid drop targets (invalid ones dim), `layout` animations when cards move; status chip colour cross-fades.
- **Lifecycle stepper:** progress line fills to the current state; completed steps get a check that draws in.
- **Impact ripple:** on "Simulate change", the source node pulses, then each level's nodes light up in sequence (250ms per level) with edges animating along the path (animated dashed stroke).
- **Version tree:** nodes and edges draw in from the root; baselined versions get a flag that drops in.
- **Check-out:** lock icon closes with a small spring; check-in: lock opens and a "v1.4 → v1.5" badge flips.
- KPI count-up (400ms); charts animate on mount only.
- AI: shimmer skeleton; violet animated gradient border on AI buttons; suggestions slide in one by one.
- Landing hero: animated graph of SCIs in the background with a ripple travelling through it; headline words fade up; floating Kanban preview with parallax tilt.
- Respect `prefers-reduced-motion`. UI feedback ≤ 500ms; never block input.

### Layout
Sidebar (240px, collapsible): logo, project switcher, nav (Dashboard, Items, Graph, Changes, Baselines, Audits, Activity, Reports, Settings) with "My queue" count badges. Top bar: breadcrumb, search/command hint, notifications bell, role chips for current project, theme toggle, user menu.

### Landing page
Hero: "Every change, approved and accounted for." (gradient highlight on "accounted for"), subtext from the problem statement, CTAs **Sign in** and **Try the demo** (logs in as demo admin with seeded data). Sections: the SCM process as an animated flow diagram; feature cards (Versioning, Change control, Impact analysis, Audits, Status reporting); "AI drafts, people decide" section; footer with course name (22CS710), team names placeholder, textbook credit.

---

## 10. Seed / demo data — "CampusConnect" (college event management app)

Users (password `demo1234`, shown on login page in demo mode): Asha (Admin), Ravi (Requester), Meera (Developer), Karthik (Developer), Neha (Reviewer), Vikram (CCA), Sana (Auditor).

SCIs (with 2–4 realistic versions each, markdown/code content):
`SCI-REQ-001` SRS · `SCI-DES-001` Architecture design · `SCI-DB-001` Database schema · `SCI-SRC-001` Auth module · `SCI-SRC-002` Event module · `SCI-SRC-003` Registration module · `SCI-SRC-004` Payment module · `SCI-SRC-005` Notification module · `SCI-TST-001` Test plan · `SCI-MAN-001` User manual.

Dependencies ("X depends on Y"):
- Architecture → SRS
- DB schema → Architecture
- Auth → Architecture, DB schema
- Event → Architecture, DB schema
- Registration → Event, Auth, DB schema
- Payment → Registration
- Notification → Registration, Event
- Test plan → SRS, Auth, Event, Registration, Payment, Notification
- User manual → SRS

Baselines: "Requirements Baseline 1.0" (SRS, Architecture), "Release 1.0" (all SCIs).
Change requests in various states so every Kanban column has cards, e.g.:
- CR-011 "Fix duplicate registration bug" — CLOSED (corrective)
- CR-012 "Update payment gateway SDK" — AUDIT (adaptive)
- CR-013 "Show remaining seats on event page" — IN_REVIEW (perfective)
- CR-014 "Add waitlist when an event is full" — PENDING_DECISION (perfective, high)
- CR-015 "Dark mode for the app" — SUBMITTED (perfective, low)
- CR-016 "Allow cash payment at venue" — REJECTED
- CR-017 "Export attendee list to Excel" — DEFERRED
Plus ~40 activity events spread over the last 6 weeks so the dashboard charts look real.

---

## 11. Required unit tests (Vitest)

| Area | Case | Expected |
|---|---|---|
| Impact | change `Event` (seed graph) | L1 = {Registration, Notification, Test plan}; L2 = {Payment}; total 4 |
| Impact | change `SRS` | L1 = {Architecture, Test plan, User manual}; L2 = {DB schema, Auth, Event}; L3 = {Registration, Notification}; L4 = {Payment}; total 9 |
| Impact | change `Payment` | L1 = {Test plan}; total 1 |
| Impact | multi-source {Auth, Event} | each SCI reported once at its minimum level; Registration L1, Payment L2 |
| Impact | depth limit 1 on `SRS` | only the 3 level-1 SCIs |
| Dependencies | add User manual → Event | allowed (no cycle) |
| Dependencies | add SRS → Test plan | rejected, cycle path [SRS, Test plan, SRS] |
| Dependencies | add Architecture → Payment | rejected, cycle path [Architecture, Payment, Registration, Event, Architecture] |
| Versioning | next minor of "1.9" | "1.10" |
| Versioning | next major of "1.10" | "2.0" |
| Versioning | compare "1.10" vs "1.9" | 1.10 is newer |
| Workflow | each valid transition in §5.4 with the right role | allowed |
| Workflow | Requester tries APPROVE | rejected (role) |
| Workflow | CCA rejects without reason | rejected (validation) |
| Workflow | SUBMITTED → CLOSED | rejected (invalid transition) |
| Workflow | Reviewer reviews own change | rejected |
| Audit auto-checks | ECO SCIs = {A, B}; versions exist for A only | check 1 fails listing B |
| Audit auto-checks | impacted {A, B, C}, changed {A, B} | check 6 lists C as impacted-but-untouched |
| Stats | CRs: submitted day 0 closed day 4; day 1→7; day 2→5 | avg cycle time = (4 + 6 + 3) / 3 = 4.33 days |
| Stats | 6 approved, 2 rejected, 1 deferred | approval rate = 75% (deferred excluded) |
| Stats | volatility: SCI with 5 versions in last 30 days, others ≤2 | flagged unstable in top 5 |

Plus one **Playwright E2E**: Ravi submits a CR → Meera evaluates (accepting impact) → Vikram approves & issues ECO → Meera checks out, edits, checks in → Neha approves review → Sana passes audit → CR is CLOSED and appears in the activity feed and in the next release notes candidate list.

---

## 12. Build phases (stop and report after each)

- **Phase 0 — Foundation:** scaffold, Docker Postgres, Prisma schema + migrations, Auth.js login, roles & `permissions.ts`, design tokens (light/dark), fonts, app shell with sidebar/top bar/page transitions, projects + members screens, seed script.
- **Phase 1 — Core logic:** `workflow.ts`, `impact.ts`, `versioning.ts`, `audit.ts`, `stats.ts` + all tests in §11 passing.
- **Phase 2 — SCIs, versions, baselines:** registry, SCI detail, editor, version history, version tree, diff viewer, dependencies editor, dependency graph + impact simulator, baselines (create, view, compare).
- **Phase 3 — Change control:** CR form, Kanban + list, CR detail with lifecycle stepper, evaluation, CCA decision, ECO, check-out/check-in with locking, reviews, audits with auto-checks, comments, notifications, activity log.
- **Phase 4 — Status reporting:** dashboard with all KPIs/charts and "My queue", activity timeline page, printable report, release notes candidate list.
- **Phase 5 — AI:** API routes + schemas + prompts + status endpoint + rate limit + `AIRecord` logging; impact suggestion, evaluation draft, release notes, diff explainer, duplicate CR check; badges and accept/reject UX; graceful no-key mode.
- **Phase 6 — Polish:** landing page with full animations, demo login, Playwright E2E, reduced-motion/accessibility/responsive passes, README (setup, architecture, SCM process explanation mapped to syllabus topics, team ownership).

## 13. Definition of done
- `npm run build`, `npm test`, `npx playwright test` pass; ESLint and TypeScript clean.
- `docker compose up -d && npm run db:seed && npm run dev` gives a fully populated demo.
- Every workflow rule is enforced server-side (verified by tests).
- App works fully without an AI key.
- README maps features to syllabus topics: SCM scenario, elements of a CM system, baselines, SCIs, dependencies & changes, SCM repository features, SCM process (identification, version control, change control, impact management, configuration audit, status reporting).

## 14. Team ownership (suggested for 4 members — adjust names)
| Member | Owns |
|---|---|
| Member 1 | Foundation: DB schema, auth, roles/permissions, app shell, design system, landing page |
| Member 2 | SCIs, versioning, version tree, diff viewer, baselines + diff explainer & release notes AI |
| Member 3 | Change control: workflow engine, CR pages, Kanban, ECO, check-out/in, reviews + evaluation-draft & duplicate-check AI |
| Member 4 | Dependency graph & impact analysis, audits, dashboard & reporting, activity log, notifications + impact-suggestion AI |

Git workflow: Member 1 completes Phase 0 on `main`; others branch `feature/<area>`, open PRs, one teammate reviews before merge, `npm test` must pass. (Fittingly, the team's own PR process is a small example of change control.)
