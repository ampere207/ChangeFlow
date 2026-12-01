# ChangeFlow

Software Configuration & Change Management for the Software Project Management (22CS710) course project.
The spec is in [`CHANGEFLOW_SPEC.md`](CHANGEFLOW_SPEC.md) and the build plan is in [`EXECUTION_PLAN.md`](EXECUTION_PLAN.md).
This is only a quick-start; the full README (architecture, mapping to syllabus topics, team ownership) comes in Phase 6.

## Quick start

```bash
cp .env.example .env              # then set AUTH_SECRET (openssl rand -base64 32)
npm install
docker compose up -d              # Postgres 16 on host port 5433
npx prisma migrate dev            # apply migrations
npm run db:seed                   # CampusConnect demo users + project
npm run dev                       # http://localhost:3000
```

Demo accounts (password `demo1234`): asha (admin), ravi (requester), meera / karthik (developers), neha (reviewer), vikram (CCA), sana (auditor), all `@changeflow.dev`.

## AI features (optional)

Set `ANTHROPIC_API_KEY` in `.env` to turn on the five AI drafts (impact suggestions, change-report draft, release notes, diff explainer, duplicate-CR check). Without it the app works fully and AI buttons are disabled. AI output is always a draft with an “AI-suggested” badge; a person with the right role accepts or edits it, and every call is logged in `AIRecord`. Calls use structured outputs, are validated with Zod (one retry), time out after 30 s, are rate-limited to 20 per user per 10 minutes, and enable Anthropic's server-side refusal fallback.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | Vitest unit tests (`lib/**/*.test.ts`) |
| `npm run test:integration` | Service-level DB tests against `changeflow_test` (create it once: `docker exec changeflow-db createdb -U changeflow changeflow_test`) |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run db:migrate` / `db:seed` / `db:reset` | Prisma |
