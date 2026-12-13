# SplitCircle — Roadmap

Last updated 2026-12-13

## How phases work

1. **One phase at a time.** Each phase is planned and approved by the owner before any file changes.
2. **One branch and one pull request per phase:** `feature/<name>`, created from the latest `main`. There is no `develop` branch.
3. **Definition of done:** `npm run check` passes (lint, typecheck, tests, build) **both locally and in a fresh clone of the branch** (a clean checkout catches anything that only works because of local build caches such as `.next/`), `npm audit` has been reviewed, docs are updated, and the owner has reviewed the result.
4. **Status has two stages:** *complete locally* (all of the above, on the developer's machine), then *complete* (the PR's GitHub CI run is green and the PR is merged by the owner).
5. Nothing is committed, pushed, merged or deployed by Claude. The owner performs all Git and deployment operations.

## Phase sequence

| Phase | Branch | Status | Goal | Key deliverables | New dependencies (need approval) |
|---|---|---|---|---|---|
| **0 Planning** | `feature/project-foundation` | ✅ Complete (PR #1 merged) | Agree on scope and design | CLAUDE.md, docs/* | none |
| **1 UI foundation** | `feature/ui-foundation` | 🟡 Complete locally; GitHub CI pending (see below) | Branded, testable skeleton with CI | See acceptance criteria below | none |
| **2 Money engine** | `feature/money-engine` | Not started | Correct calculations before any UI or DB | `src/domain`: currencies, parse/format, equal/exact/percentage splits, net balances, settlement suggestions; 100% branch coverage and invariant tests; ESLint ban on float APIs in `src/domain`; landing-page example amounts switched to the domain formatter; `npm test` added to CI | `@vitest/coverage-v8` (dev) |
| **3 Local database** | `feature/database` | Not started | Schema, RLS and RPCs, proven by tests | Supabase CLI init; migrations for all tables, helpers, RPCs and triggers; fictional `seed.sql`; pgTAP RLS/RPC suite; generated `src/types/database.ts`; DB test job in CI | `supabase` CLI (dev); **Docker Desktop** (system, owner installs) |
| **4 Auth & profiles** | `feature/auth` | Not started | Sign up, log in, profile | `@supabase/ssr` clients, `src/proxy.ts`, DAL, `src/lib/env.ts`, auth pages, callback route, profile settings; first Playwright test and E2E CI job | `@supabase/supabase-js`, `@supabase/ssr`, `server-only`, `@playwright/test` (dev) |
| **5 Groups & invitations** | `feature/groups` | Not started | Create, invite, join, manage members | Group pages, invite link flow, roles, leave/remove | — |
| **6 Expenses** | `feature/expenses` | Not started | Add, edit and delete with three split methods | Expense form (mobile-first), split editors with live remainder, idempotent create, version-checked creator-only edit | — |
| **7 Balances & settlements** | `feature/settlements` | Not started | Who owes whom; record, edit and delete repayments | Balance view, suggestions, settlement form, creator-only edit/soft delete with audit trail and concurrency tests | — |
| **8 Activity & dashboard** | `feature/dashboard` | Not started | History and home screen | Activity feed with before/after details; dashboard per currency | — |
| **9 Account & data rights** | `feature/account` | Not started | Export and deletion | JSON export route; deletion flow with service-role server module | — |
| **10 PWA** | `feature/pwa` | Not started | Installable app | `app/manifest.ts`, PWA icon sizes (extend `scripts/generate-icons.mjs`), static-only service worker, offline page | none (hand-written SW) |
| **11 Hardening & beta** | `feature/hardening` | Not started | Safe to invite friends | Full multi-account E2E suite, security headers/CSP, accessibility pass, security review, `engines` field; **with approval:** hosted Supabase project, Vercel deploy, custom SMTP for auth emails | possibly an SMTP provider (free tier) |

Branch names are suggestions; the owner creates each branch.

Why this order: the money engine (Phase 2) and the RLS/RPC layer (Phase 3) carry the highest risk and are the hardest to change later. Both are proven by automated tests before any UI depends on them. The UI phases (5–8) then become mostly wiring.

## Phase 1 acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Scripts `typecheck`, `test`, `test:watch`, `check` and `icons` exist and work | ✅ Local |
| 2 | Vitest runs with the `@/` alias resolved natively by Vite 8 (`resolve.tsconfigPaths`), with no plugin. One infrastructure smoke test passes and fails when the alias is disabled | ✅ Local. `passWithNoTests` is **not** used |
| 3 | `.nvmrc` = `26` (major-only pin). Node 26 is LTS and satisfies every installed package's `engines` range | ✅ Local |
| 4 | `.env.example` is committable; real `.env*` files stay ignored | ✅ Local |
| 5 | Branded, mobile-first placeholder page: indigo primary, amber accent, emerald/red money colours with WCAG AA contrast in light and dark mode | ✅ Local: headless Edge screenshots at 360 / 768 / 1280 px, light and dark |
| 6 | Original SplitCircle favicon, SVG icon and Apple touch icon replace the Next.js defaults | ✅ Local: served with correct `<link>` tags |
| 7 | Starter boilerplate removed (page, metadata, unused `public/` SVGs); README rewritten | ✅ Local |
| 8 | CI workflow (`verify`: lint, typecheck, build) with SHA-pinned actions; monthly Dependabot updates for GitHub Actions | ✅ Written. ⏳ **GitHub run pending:** it first runs when the owner opens the Phase 1 PR |
| 9 | `npm run check` passes and `npm audit` has been reviewed | ✅ Local (0 vulnerabilities) |

**After the first green CI run (owner):** create the `main` ruleset (require a PR, require the `verify` check, require an up-to-date branch, block force-push and deletion), and enable secret scanning with push protection and Dependabot alerts. Then mark Phase 1 ✅ Complete.

## Later (post-MVP backlog)
Expo/React Native apps on the same backend (`src/domain` extracted to a shared package) · multiple payers · shares/ratio splits · receipts · recurring expenses · categories and search · notifications · placeholder (unregistered) members · multi-currency with explicit conversion rates · CSV export · realtime updates · manual light/dark toggle.
