# Socend Operations · CLAUDE.md

## Purpose
Internal operations app for Socend Construct (named „Socend CVR" until 2026-12-23; tables keep the `cvr_` prefix). Three areas: Proiecte (trackers per job), Situații de lucrări (situații, invoices, payments, garanții) and Comercial (partners, contracts, offers, access). Hierarchy: Proiect → Joburi (migration 0039 removed the task and deliverable levels). There is no site app: Șantier and the `site` role's phone screen were removed on 2026-12-08. UI is 100% Romanian with diacritics (comma-below ș, ț). Numbers in Romanian format: 2.482.395 lei · 35,4%.

## Loop protocol (how to work)
- Work `BRIEF.md` top to bottom. One task = one commit. Check off each task with its commit hash.
- Verify before checking off: `npm run build` passes, `npm test` passes, and for UI tasks save a screenshot to `/qa/` (use Chrome DevTools MCP, 390px and 1280px widths).
- Never ask the user questions. Ambiguity: pick the simplest option that matches the design file, log one line in `DECISIONS.md`, continue.
- Do not pause between phases. Review happens once, at the end, via pull request.
- On any new session: read this file, read `BRIEF.md`, resume at the first unchecked task.

## Hard stops (the only reasons to stop and ask)
1. A migration would DROP, ALTER, TRUNCATE or DELETE anything in a table this project did not create.
2. An action costs money (new Supabase project/branch, paid service, domain).
3. Auth that only a human can do (e.g. `/design-login`). Ask once, then continue.

## Tech stack
- Vite + React + TypeScript + Tailwind CSS
- Supabase JS v2. Shared Supabase project (Socend), ref: `rvqsjxgybqbphrnhhyfz`. This database is shared with the P&L app (and Pontaj later). Treat it as production.
- Tests: Vitest. Git: GitHub, feature branch + PR.
- Dev port: open the parent folder `CLAUDE.md` port registry, claim the next free port, record it there and in `package.json` (`vite --port <port>`).

## Database safety (non-negotiable)
- First action on the DB: read-only inspection (`list_tables` on all schemas). Never modify existing P&L or Pontaj tables.
- All schema changes via migration files, additive only. New tables prefixed `cvr_` except the shared skeleton: `projects`, `jobs`, `tasks`, `deliverables` (create only if they do not exist; if they exist, extend additively).
- RLS ON for every table this project creates. Roles via auth user metadata: `admin` (all), `finance` (all except settings), `site` (read skeleton, insert/update daily entries only). No anonymous access.
- Two access levels (0057). Complet = roles `admin`/`finance`. Execuție = email listed in `cvr_acces` (Comercial → Acces): view-only, reads the `cvr_x_*` views where prices and values are 0, has no policy on any money table. In the app read `projects`, `jobs`, `cvr_trackers`, `cvr_tracker_rows` through `sursa()` from `src/lib/nivel.ts`. A new tracker kind must be added to `cvr_config_fara_preturi`, and a new money table gets no policy for Execuție.
- Hours come from the HR app (Pontaj), read-only, through the views `cvr_labour_by_project/job/task/day` over `pontaj_timesheets` (0023). Never write to any `pontaj_*` table and never read salary tables. Labour cost in lei per job = project wage cost from P&L × job hours ÷ project hours (`manoperaProiect()` in `src/data/labour.ts`); it shows only when P&L has paid wages, never from an invented hourly rate.
- P&L is read only through SECURITY DEFINER functions gated on the Complet level: `cvr_project_pnl_costs()` (0026, costs by group) and `cvr_pnl_facturi()` (0060, invoices and payments per linked project). Never write to P&L tables (`incasari`, `plati`, `proiecte`, ...).
- A contract in Comercial (`cvr_contracts`: valoare, garantie_pct, job_ids, 0059) is the source for garanție and the subcontractor contract number: saving it pushes them to `cvr_sit_garantii` and to the job's tracker config (`tinte()` in `src/domain/comercial.ts`). Only accounts in `cvr_comercial_access()` read contracts and partners.
- `jobs.value` and `jobs.done_pct` are typed by a human in „Editează" and count only for jobs with no priced tracker (2026-12-23). For a job with a priced tracker (fundatii, pozitii, galerie) the value and the work done come from the tracker.
- Seed data lives in one clearly named migration (`seed_demo_termoficare`) so it can be removed in one step.

## Design source
- The imported Claude Design file `Socend CVR App.dc.html` is the single source of truth for layout, spacing, component structure and UI copy. Extract design tokens into `src/design/tokens.ts`.
- Aesthetic: clean, Apple-like. White borderless cards on `#FAF9F6`, radius 16 to 20px, soft diffuse shadows, frosted translucent top bar, SF Pro or Inter, tabular numbers, generous white space. Teal `#115468` only on the Șantier day header (Alex changed it from navy at the 2026-07-07 review), yellow `#E2E04A` only there.
- Palette: bg `#FAF9F6`, card `#FFFFFF`, border `#E8E8E8`, dark `#0D1A2D`/`#14263F`, text `#0D1A2D`/`#5B6673`, primary `#58A834` (hover `#46862A`, tint `#DDEDDC`), links `#115468`, success `#58A834`, warning `#F0A800`, error `#D64545`. Never pure black.

## Domain rules
- No people, crews or names in this app. Labour is Pontaj's job. This app only shows hours and, when P&L has wages, a cost in lei per job.
- Billing pipeline per project: Depus → Certificat → Facturat → Încasat.

## KPI formulas (exact, do not improvise)
- Produs (lucrări executate, lei) per job, client side (changed 2026-12-23, Alex approved): priced tracker → quantities × prices, and never less than what is already measured; no priced tracker → `jobs.value` × `jobs.done_pct`. One function for every screen: `cifre()` in `src/domain/sitfin.ts`. The Proiecte list and „Situații de lucrări" must always show the same numbers (`baniProiect()` in `src/data/situatii.ts`).
- Contract per project = sum of its jobs (tracker price list or `jobs.value`); `projects.contract_value` is used only when that sum is 0.
- De facturat = signed situații with no invoice; Facturat neîncasat = rest of invoiced situații; Garanții = `cvr_sit_garantii`. The old `cvr_job_billing` and `projects.retentie_pct` are no longer read.
- plan_pct = clamp((today − start) / (end − start), 0, 1) per job; project plan = value-weighted
- behind_days = (plan_pct − done_pct) × job_duration_days; project = value-weighted; positive = behind
- cost_var = (job_budget_total × done_pct) − actual_cost; positive = under budget
- margin = (EV − cost) / EV
- WIP (în lucru) = Produs − Măsurat
- KPI colours: schedule <2 days good, 2 to 7 warning, >7 error; cost_var ≥0 good else error; margin ≥15% good, 8 to 15% warning, else error; cash ≥90% good, 70 to 90% warning, else error.

## Git workflow
- `git init`, empty `main`, work on `feature/cvr-v1`. Conventional commits (`feat:`, `fix:`, `chore:`).
- Phase 8: push branch, open PR with `gh pr create`, include summary + `/qa` screenshots. Merge only after Alex says so in chat (e.g. "merge it"); never merge on your own. Merging to `main` deploys to production (socend-cvr.vercel.app).
