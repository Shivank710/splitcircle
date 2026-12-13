# SplitCircle — Roadmap

Status: Draft for review · Last updated 2026-12-13

We work one phase at a time. Each phase ends with `lint`, `typecheck`, `test` and `build` all passing, the docs updated, and owner review. Nothing is pushed or deployed without approval.

| Phase | Goal | Key deliverables | New dependencies (need approval) |
|---|---|---|---|
| **0 Planning** ✅ (in review) | Agree on scope and design | CLAUDE.md, docs/* | none |
| **1 Foundation** | Clean, testable skeleton | `typecheck` and `test` scripts; `vitest.config.ts`; folder skeleton; replace the boilerplate page with a branded placeholder; `.env.example` + `!.env.example` in `.gitignore`; README rewrite; `.nvmrc`; **GitHub Actions CI** (lint, typecheck, build; see ARCHITECTURE.md §8); then owner sets the `main` ruleset (required checks) and enables secret scanning + Dependabot alerts | none expected (`server-only` maybe) |
| **2 Money engine** | Correct calculations before any UI or DB | `src/domain`: currencies, parse/format, equal/exact/percentage splits, net balances, settlement suggestions, with 100% branch coverage and invariant tests | `@vitest/coverage-v8` (dev) |
| **3 Local database** | Schema, RLS and RPCs, proven by tests | Supabase CLI init; migrations for all tables, helpers, RPCs and triggers; fictional `seed.sql`; pgTAP RLS/RPC suite; generated `src/types/database.ts` | `supabase` CLI (dev); **Docker Desktop** (system) |
| **4 Auth & profiles** | Sign up, log in, profile | `@supabase/ssr` clients, `src/proxy.ts`, DAL, auth pages, callback route, profile settings; first Playwright test | `@supabase/supabase-js`, `@supabase/ssr`, `@playwright/test` (dev) |
| **5 Groups & invitations** | Create, invite, join, manage members | Group pages, invite link flow, roles, leave/remove | — |
| **6 Expenses** | Add, edit and delete with three split methods | Expense form (mobile-first), split editors with live remainder, idempotent create, version-checked edit | — |
| **7 Balances & settlements** | Who owes whom; record, edit and delete repayments | Balance view, suggestions, settlement form, creator-only edit/soft delete with audit trail and concurrency tests | — |
| **8 Activity & dashboard** | History and home screen | Activity feed with before/after details; dashboard per currency | — |
| **9 Account & data rights** | Export and deletion | JSON export route; deletion flow with service-role server module | — |
| **10 PWA** | Installable app | `app/manifest.ts`, icons, static-only service worker, offline page | none (hand-written SW) |
| **11 Hardening & beta** | Safe to invite friends | Full multi-account E2E suite, security headers/CSP, accessibility pass, security review; **with approval:** hosted Supabase project, Vercel deploy, custom SMTP for auth emails | possibly an SMTP provider (free tier) |

Why this order: the money engine (Phase 2) and the RLS/RPC layer (Phase 3) carry the highest risk and are the hardest to change later. Both are proven by automated tests before any UI depends on them. UI phases (5–8) then become mostly wiring.

## Later (post-MVP backlog)
Expo/React Native apps on the same backend (`src/domain` extracted to a shared package) · multiple payers · shares/ratio splits · receipts · recurring expenses · categories and search · notifications · placeholder (unregistered) members · multi-currency with explicit conversion rates · CSV export · realtime updates.
