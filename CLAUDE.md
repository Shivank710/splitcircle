# SplitCircle

Mobile-first expense-sharing web app (invitation-based personal beta). Original branding; not a Splitwise clone.
Owner is an experienced Salesforce developer learning full-stack: explain key decisions, with Salesforce analogies where helpful.

@AGENTS.md

## Stack
Next.js 16.5 App Router (Turbopack, `cacheComponents` on) · TypeScript strict · Tailwind 4 · shadcn/ui (base-nova / Base UI) · Lucide · Zod 4 · Supabase (Postgres, Auth, RLS) · Vitest · Playwright · Vercel.
Windows dev machine: shell commands must work in PowerShell and Git Bash.

## Commands
- `npm run dev`: dev server
- `npm run lint` / `npx tsc --noEmit` / `npm run build`
- Tests: `npm test` (Vitest; script added in Phase 1). DB tests: `npx supabase test db` (Phase 3)

## Layout
`src/app` routes (thin) · `src/features/<feature>` actions/queries/schemas/components · `src/components` shared UI (`ui/` = shadcn) · `src/domain` pure money logic (no framework imports) · `src/lib` integrations (supabase, env, auth DAL) · `src/types` shared/generated types · `supabase/migrations` SQL · `docs/` specs.

## Non-negotiable rules
- **Money:** integer minor units only; never floats, `parseFloat`, `*100` or `toFixed` for money. Parse input as strings. Splits sum exactly to the total. Deterministic rounding (see docs/ARCHITECTURE.md §6). One currency per group; never add amounts across currencies.
- **Security:** the DB is the security boundary (RLS on every table; financial writes only through `security definer` RPCs with `search_path = ''`). Server actions re-verify the session and membership. The service-role key is used only in `src/lib/supabase/admin.ts` (`server-only`). Never put user data in `use cache` / `use cache: remote`. Service worker caches static assets only. Don't log amounts, descriptions, emails or tokens.
- **Data:** fictional data only (`@example.test`). Soft deletes and append-only activity logs; never hard-delete financial rows.
- **Permissions:** expenses and settlements can be edited or deleted only by their creator (no admin override), checked in both the server and the DB. Settlement payer, receiver, group and currency are immutable.
- **Git:** `feature/*` → PR → `main`; no `develop` branch. CI (Phase 1+) runs on PRs to main, pushes to main, and manual runs.
- **Process:** one phase at a time (docs/ROADMAP.md); explain the plan before editing files; no new dependency without a reason and approval; run lint, typecheck, tests and build at phase end; keep docs current. **Never push, deploy or enable paid services without explicit approval.** Stay inside this project folder.

## Docs
docs/PRD.md (scope, permissions, acceptance criteria) · docs/ARCHITECTURE.md (structure, money rules) · docs/DATABASE.md (schema, RLS, RPCs) · docs/SECURITY.md · docs/ROADMAP.md
