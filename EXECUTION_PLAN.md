# ChangeFlow — Execution Plan

> Derived from `CHANGEFLOW_SPEC.md` (the source of truth). This plan only adds sequencing, concrete tasks, exit criteria, and decisions on points the spec leaves open. Where this plan and the spec disagree, the spec wins unless the team signs off on a decision in §2.

---

## 0. Environment check (done 2026-11-30)

| Item | Found | Implication |
|---|---|---|
| Node / npm / pnpm | v24.16 / 11.13 / 10.33 | Fine. Use **npm** (spec's commands use `npm run …`). |
| Docker + Compose | 29.1 / 2.40, daemon running | Fine. |
| **Port 5432** | **Already taken by a native PostgreSQL 16** | Docker Postgres must publish on **5433** → `DATABASE_URL=…@localhost:5433/changeflow`. (Alternative: use the native server; not recommended, it's less reproducible for teammates.) |
| Port 3000 | Free | `next dev` default is fine. |
| Git | Folder is **not** a git repo | `git init` at the start of Phase 0 (spec §14 assumes Git + PRs). |
| Folder name | `ChangeForge`, product name is `ChangeFlow` | Keep the folder; package name `changeflow`. |
| Stray file | `CHANGEFLOW_SPEC.md:Zone.Identifier` (Windows download metadata) | Delete it and add `*:Zone.Identifier` to `.gitignore`. |

---

## 1. Checks on the spec (fixtures confirmed)

I traced the §11 impact and cycle tests by hand against the §10 seed graph, and they all hold:

- Event → L1 {Registration, Notification, Test plan}, L2 {Payment} = 4 ✔
- SRS → L1 {Arch, Test plan, Manual}, L2 {DB, Auth, Event}, L3 {Registration, Notification}, L4 {Payment} = 9 ✔
- Payment → L1 {Test plan} ✔; {Auth, Event} → Registration L1, Payment L2 ✔
- Cycle `Architecture → Payment` → expected path `[Architecture, Payment, Registration, Event, Architecture]`. **Note:** Registration also reaches Architecture through Auth and through DB schema, and those paths are just as short. The test only passes if path search is **deterministic and follows edge insertion order** (the seed lists Registration → *Event*, Auth, DB). So `impact.ts`/cycle detection will walk edges in the order given (in the DB, `ORDER BY createdAt, id`).
- Stats fixture: (4 + 6 + 3) / 3 = 4.33 ✔; approval rate 6 / 8 = 75% ✔

---

## 2. Decisions on gaps in the spec (defaults I'll use unless you say otherwise)

| # | Gap | Proposed default |
|---|---|---|
| D1 | **SCI status lifecycle** isn't fully defined. | `DRAFT` →(owner/dev "request review")→ `UNDER_REVIEW` →(include in baseline)→ `BASELINED` →(check-out)→ `CHECKED_OUT` →(check-in)→ `UNDER_REVIEW` →(CR **closed**)→ `BASELINED`. A baseline can include `UNDER_REVIEW` or `BASELINED` SCIs, never `DRAFT` or `CHECKED_OUT` (matches §5.3). |
| D2 | **Approve vs. issue ECO:** two transitions in §5.4, but "approve + ECO" is a single transaction in §7. | The approve dialog includes ECO task assignment. **Approve & issue ECO** runs in one transaction and logs both events (APPROVED → IN_PROGRESS). A plain **Approve** (ECO later) is also allowed, so the APPROVED state and its Kanban column stay real. |
| D3 | **"Own change"** isn't defined for the review and audit bans. | Reviewer ≠ author of the version being reviewed. Auditor ≠ any version author or ECO assignee on that CR. (The requester *may* audit; say if you want that banned too.) |
| D4 | **Review rounds:** what happens after "request changes" → IN_PROGRESS. | Affected ECO tasks reset to `TODO` (SCI can be checked out again). Reviews carry a `round` number, and "approves all" means every ECO SCI's latest version has an APPROVED review in the current round. Adds `round Int` to `Review` (small schema addition). |
| D5 | **Effort mismatch:** `Evaluation.effortDays Float` vs AI `{low, likely, high}`. | Store `effortDays` = likely, and add an optional `effortRange Json?` for the AI range. |
| D6 | **"Try the demo"** needs a switch. | Add `DEMO_MODE=true` to `.env.example`. It shows demo credentials on the login page and enables one-click login as Asha. |
| D7 | **Pure core vs. Prisma types.** | `lib/core/types.ts` defines plain TS types/enums that mirror Prisma. `lib/core/*` never imports Prisma or Next, so tests need no DB. Mapping happens in `lib/actions/*`. |
| D8 | **Kanban drag into a column needing a form** (e.g. Decision). | Drop → dialog opens with the required fields → submit runs the server action → card moves on success, snaps back with a toast on error/cancel. Allowed columns are computed from `getAllowedTransitions`. |
| D9 | **Automatic transitions** (IN_PROGRESS → IN_REVIEW when all tasks are checked in). | Modelled in `workflow.ts` as `actor: SYSTEM` transitions, fired inside the check-in transaction. |
| D10 | **Library versions:** the spec pins Next 15 / Tailwind 4 / Auth.js v5. | Pin exactly what the spec says: `next@15.x` (not 16), `next-auth@5` beta, Prisma at the latest version compatible with Next 15. All pinned in `package.json`, no `^` on framework deps. |
| D11 | Hosted file uploads (Neon + serverless). | Use a `StorageAdapter` interface with a local `/uploads` implementation, as the spec asks. Hosted storage is out of scope. |
| D12 | **Seed consistency:** each seeded CR's history must be real (e.g. CR-012 in AUDIT needs an evaluation, decision, ECO, check-ins and reviews), or audit auto-checks look broken. | The seed builds each CR by replaying its lifecycle through the **same core functions**, with back-dated timestamps spread over 6 weeks. |

---

## 3. Cross-cutting patterns (set up in Phase 0, used everywhere)

1. **Server action wrapper** `lib/actions/_action.ts`: `action(schema, permission, handler)`. It does Zod parse → load session + project membership → `can(user, action, resource)` → run the handler inside `prisma.$transaction` → write the `ActivityEvent` → `revalidatePath`. It returns `{ ok, data } | { ok: false, error, code }` and never throws raw errors to the client.
2. **Permissions** `lib/core/permissions.ts`: one `can()` with a typed `Action` union. Every action has a matching row in a permissions table that is unit-tested.
3. **Activity + notifications** `lib/activity.ts`: `record(tx, event)` and `notify(tx, userIds, …)`, always written in the same transaction as the change.
4. **Atomic lock:** check-out is `updateMany({ where: { id, checkedOutById: null, status: BASELINED|… }})`. If the count is 0, the call fails with "Locked by X since HH:MM".
5. **IDs:** CR numbers and SCI keys come from a per-project counter, incremented inside the transaction with `SELECT … FOR UPDATE` on the project row, so two people can never get the same number.
6. **UI primitives:** `<Key>` (mono, e.g. `CR-014`), `<Version>`, `<StatusChip>`, `<RelativeTime>` (exact time on hover), `<ConfirmDialog consequence="…">`, `<EmptyState>`, `<AIBadge>`. All are built once in Phase 0/2 and reused.

---

## 4. Phases

Each phase ends with **`npm run lint && npm run typecheck && npm test` green**, a short report (what was built, what was deferred, screenshots for UI phases), and a **stop for review** (spec §12).

### Phase 0 — Foundation
**Goal:** you can log in to a seeded project and see an empty but themed app shell.

1. `git init`, `.gitignore`, delete Zone.Identifier, scaffold Next 15 (App Router, TS strict, ESLint, Tailwind v4, `src`-less layout as in spec §3). Add a `typecheck` script.
2. `docker-compose.yml` with Postgres 16 on **host port 5433**, a named volume, and a healthcheck. `.env.example` per spec + `DEMO_MODE` (with `DATABASE_URL` using 5433).
3. Prisma schema: every model in §7 plus D4/D5 additions, enums, indexes (`@@unique([projectId,key])`, `@@unique([projectId,number])`, `@@unique([fromSciId,toSciId])`), and per-project counters. First migration.
4. Auth.js v5: credentials provider, bcrypt, JWT session carrying `userId`. Middleware protects `(app)`. Login page.
5. `lib/core/types.ts` + `lib/core/permissions.ts` (role matrix from §4 + self-review/self-audit ban) **with tests** (the test runner goes in now).
6. Design system: tokens from §9 as CSS variables in light and dark, Tailwind v4 `@theme` mapping, shadcn/ui init re-themed to graphite + jade, fonts (Manrope/Inter/JetBrains Mono via `next/font`), and a theme toggle.
7. App shell: collapsible 240px sidebar, project switcher, nav with badge slots, top bar (breadcrumb, ⌘K hint, bell placeholder, role chips, theme toggle, user menu), page transition wrapper (fade + 6px rise, reduced-motion aware).
8. Projects list + create; Settings → members (admin creates user, assigns roles per project).
9. Seed skeleton: 7 users, CampusConnect project, memberships (the full seed is finished in Phase 3, since it needs the workflow logic).

**Exit:** `docker compose up -d && npx prisma migrate dev && npm run db:seed && npm run dev` → log in as Asha → see the shell, switch theme, and manage members. A non-admin calling the member action directly is refused by the server.

### Phase 1 — Core logic (pure TS, test-first)
**Goal:** every rule in the spec is encoded and proven before any UI depends on it.

- `versioning.ts`: parse/format/compare `major.minor`, `nextMinor`, `nextMajor`, branch handling.
- `impact.ts`: `analyzeImpact(edges, changedIds, { maxDepth })` → `{ impacted: {id, level, path[]}[], countsByLevel }` (multi-source BFS, each SCI kept at its minimum level). `detectCycle(edges, newEdge)` → `null | path[]`, deterministic order (§1).
- `workflow.ts`: transition table (from, to, roles, required fields, side-effect tags), `getAllowedTransitions(cr, user, ctx)`, `assertTransition(...)` throwing typed errors (`INVALID_TRANSITION`, `FORBIDDEN_ROLE`, `VALIDATION`, `SELF_REVIEW`).
- `audit.ts`: `runAutoChecks({ ecoSciIds, versionsUnderCr, reviews, impactedSciIds, changedSciIds })` → checks 1, 2, 4, 6 with evidence.
- `stats.ts`: cycle time, decision time, approval rate, volatility top-5, opened vs. closed per week, overdue tasks.
- Tests: **every row of §11**, plus a fixture `lib/core/__tests__/fixtures/campusconnect.ts` (the seed graph, shared later with `prisma/seed.ts` so the two can't drift) and table-driven tests covering every transition × role.

**Exit:** `npm test` green and coverage of `lib/core` ≥ 90%.

### Phase 2 — SCIs, versions, baselines, dependencies
1. SCI registry: table and card views, filter/sort, type icons, status chips, owner avatar, relative "last changed", empty state.
2. Register/edit draft SCI (markdown editor; Shiki for SOURCE), tags, attachments via `StorageAdapter`. The lock icon and explanation appear on baselined SCIs, and the server refuses edits to them.
3. SCI detail with tabs: Content · History · Tree · Compare · Dependencies.
4. Version history and **restore** (creates a new version; needs an approved CR if baselined).
5. **Diff viewer:** jsdiff line diffs with word-level highlights, side-by-side and inline views, +/− stats, Shiki highlighting for source.
6. **Version tree:** React Flow + dagre, branch lanes, baseline flags, draw-in animation, and a list alternative for accessibility.
7. Dependencies editor (add/remove, cycle rejected with the path shown).
8. **Dependency graph page** + **Simulate change** ripple (250ms per level, animated dashed edges, side panel grouped by level with paths) and a list alternative.
9. Baselines: create (SCI picker with eligibility rules + optional major bump, confirm dialog stating the consequence), detail, **compare two baselines** (added/removed/changed + causing CRs), timeline, baseline audit hook (filled in Phase 3).

**Exit:** with seeded SCIs, a user can browse, diff and tree every SCI, simulate impact on the graph (results match the Phase 1 tests), and create and compare baselines.

### Phase 3 — Change control (the core)
1. New-CR form (Zod, related SCI picker); CR number allocation.
2. Change board: dnd-kit Kanban with keyboard sensor, valid/invalid drop highlighting, form-on-drop (D8), layout animations, plus a filterable list view.
3. CR detail: header, animated **lifecycle stepper**, and tabs Overview · Impact · Evaluation · Decision · ECO & Work · Review · Audit · Activity.
4. Impact tab (graph result from related SCIs; slot for AI suggestions) → evaluator confirms the affected list.
5. Evaluation form → PENDING_DECISION.
6. CCA decision: approve / reject (reason) / defer (reason + revisit date) / reopen, and **Approve & issue ECO** (D2).
7. ECO tasks: per-SCI assignee/description/due date, status roll-up.
8. **Check-out / working copy / check-in** with the atomic lock, lock and version-bump animations, admin force-release (logged), and the system transition to IN_REVIEW (D9).
9. Review: per-SCI diff, comments, approve / request changes (D4), self-review blocked.
10. Audit: checklist with the 6 questions, auto-checks pre-filled with evidence, pass → CLOSED (SCIs → BASELINED per D1), fail → findings → IN_PROGRESS. Audits page + baseline audit.
11. Withdraw (requester/admin), comments thread, notifications (bell, mark read), activity events on every transition.
12. **Finish the seed** (D12): 10 SCIs with 2–4 versions each, dependencies, both baselines, CR-011…017 in the stated states, ~40 back-dated events.
13. **Integration tests** for the server actions against a test DB (one per guard: wrong role, self-review, double check-out race, invalid transition). These prove "enforced server-side" (§13).

**Exit:** the full lifecycle can be clicked through by switching users, and every Kanban column has seeded cards.

### Phase 4 — Status reporting
- Dashboard: KPI cards with count-up (cycle time, decision time, approval rate, locked SCIs, overdue tasks), donut/bar/line charts (Recharts, animate on mount only), volatility top-5 "unstable", **My queue** (role-aware), next-release candidates.
- Sidebar badge counts wired to My queue.
- Activity page: filterable timeline with icons and entity links.
- Printable report: date range, print stylesheet, "Save as PDF".
- ⌘K command palette (jump to SCI/CR by key, run actions).

**Exit:** dashboard numbers match `stats.ts` run over the seed, and the print preview is clean.

### Phase 5 — AI
1. Read the current Anthropic SDK docs first (structured tool use, forced `tool_choice`, timeouts), then build `lib/ai/client.ts` with a 30s timeout, Zod validation, one retry on invalid output, an in-memory rate limit of 20 per 10 min per user, and an `AIRecord` log for every call.
2. `GET /api/ai/status` → `{ enabled }`. Without a key, AI buttons are disabled with a tooltip and nothing else breaks.
3. The five endpoints from §6, with prompts in `prompts.ts` and schemas in `schemas.ts`, plus input truncation for large content and diffs.
4. UX: violet gradient-border buttons, shimmer loading, suggestions sliding in, `AIBadge` + `reason`, accept/reject per item, `acceptedById` written on accept. **AI never calls a mutating action.**
5. Tests: schema validation, retry path, rate limiter, no-key mode (SDK mocked).

### Phase 6 — Polish and done
- Landing page: animated SCI graph hero with a ripple, headline fade-up with gradient on "accounted for", parallax Kanban preview, SCM process flow, feature cards, "AI drafts, people decide", footer (22CS710, team placeholders, textbook credit). "Try the demo" button (D6).
- Playwright E2E `e2e/change-flow.spec.ts` covering the exact §11 scenario against a freshly seeded DB.
- Passes for accessibility (axe, focus rings, aria, keyboard Kanban), reduced motion, and tablet layout.
- README: setup, architecture, SCM process explanation, syllabus-topic mapping (§13 list), team ownership.
- Check the definition of done (§13): `build`, `test`, `playwright test`, lint, typecheck, and a cold start from `docker compose up`.

---

## 5. Requirement → phase traceability

| Spec § | Phase |
|---|---|
| §2 stack, §3 structure, §4 roles, §9 design tokens/shell | 0 |
| §5.4 state machine, §5.5 algorithm, §5.2 numbering, §5.6 auto-checks, §5.7 metrics, §11 unit tests | 1 |
| §5.1, §5.2 UI, §5.3, §5.5 graph UI | 2 |
| §5.4 UI, §5.6 UI, §5.7 notifications/activity, §5.8, §8 lock atomicity, §10 seed | 3 |
| §5.7 dashboard/report, §8 command palette | 4 |
| §6 | 5 |
| §9 landing + motion polish, §11 E2E, §13 DoD, README | 6 |

## 6. Team split (spec §14)
Phase 0 lands on `main` (Member 1). After that, Phase 1 modules can be split in parallel: workflow → M3, impact/audit/stats → M4, versioning → M2, with `permissions` already done by M1. Phases 2–5 follow §14 ownership on `feature/<area>` branches, with PR review and `npm test` required before merge.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Next 15 + Auth.js v5 beta + Prisma version friction | Pin exact versions in Phase 0; smoke-test login before building more. |
| React Flow + animations become sluggish | Graphs are small (~10–50 nodes); memoise nodes and keep animation in CSS/Framer, not re-layout. |
| Seed data out of sync with the workflow rules | Seed replays transitions through the core (D12). |
| Kanban drag + forms complexity | Do the list view + action buttons first, then add drag on top. |
| Scope creep in the animation polish | All motion is in Phase 6 except what each feature strictly needs; reduced-motion is always respected. |

---

## 8. Status (2026-12-01) — all phases complete

| Phase | Delivered |
|---|---|
| 0 Foundation | Next 15 + Prisma 6 + Auth.js v5, Docker Postgres (port 5433), design tokens, app shell, projects & members |
| 1 Core logic | `lib/core` (workflow, permissions, impact, versioning, audit, stats) with every §11 test |
| 2 SCIs & baselines | Registry, editor, history, diff, version tree, dependencies, graph + impact simulation, baselines |
| 3 Change control | `lib/services/change-control.ts`, Kanban, CR page, ECO, check-out/in, reviews, audits, notifications, seed replay, DB integration tests |
| 4 Status reporting | Dashboard, "My queue" + sidebar badges, activity timeline, printable report, Ctrl/Cmd+K palette |
| 5 AI | Five AI drafts with accept/reject, AIRecord logging, rate limit, no-key mode |
| 6 Polish | Animated landing page, Playwright E2E + axe (WCAG A/AA) suite, accessibility/contrast/responsive fixes, CR attachments, Load demo data, README |

**Definition of done (§13):** `npm run build`, `npm test`, `npm run test:integration`, `npx playwright test` pass; ESLint and TypeScript clean; `docker compose up -d && npm run db:seed && npm run dev` gives a populated demo; workflow rules are enforced on the server and tested; the app works without an AI key; the README maps features to the syllabus.

### Deviations from the spec (deliberate)

- **Model calls use structured outputs, not forced `tool_choice`** — current Claude models reject forced tool choice; `output_config.format` returns schema-constrained JSON, which is then validated with Zod (one retry). Server-side refusal fallback is enabled.
- **Status donut groups the 11 CR states into 5 stages** — 11 hues failed the colour-blindness check; exact per-state counts are in the chart's table view, and the board keeps the spec's state colours.
- **Accent colours have "ink" variants for text** (e.g. jade `#0a7a58` in light mode) so small text meets WCAG AA; fills and borders keep the spec colours.
- **Extra demo CRs** (CR-008…010, CR-018…021) so every board column has cards and the charts have history.
- **Schema additions:** `Attachment`, `KeyCounter`, `ChangeRequest.reviewRound`, `AIRecord.accepted/acceptedAt/subjectId`, `Evaluation.effortRange`.
- **AI verified against a local mock of the Messages API only** — no real API calls were made during the build (no key configured).
