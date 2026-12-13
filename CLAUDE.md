# SplitCircle

Mobile-first expense-sharing web app (invitation-based personal beta). Original branding; not a Splitwise clone.
Owner is an experienced Salesforce developer learning full-stack: explain key decisions, with Salesforce analogies where helpful.

@AGENTS.md

## Stack
Next.js 16.5 App Router (Turbopack, `cacheComponents` on) · TypeScript strict · Tailwind 4 · shadcn/ui (base-nova / Base UI) · Lucide · Zod 4 · Supabase (Postgres, Auth, RLS) · Vitest · Playwright · Vercel.
Node 26 LTS (`.nvmrc` pins the major only). Windows dev machine: shell commands must work in PowerShell and Git Bash.

## Commands
- `npm run dev`: dev server
- `npm run check`: lint, typecheck, test and build (the phase-end gate)
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run build`
- `typecheck` runs `next typegen` first: global types like `LayoutProps`/`PageProps` live in generated `.next/types`, which a fresh CI checkout doesn't have. Before calling CI-ready, verify in a fresh clone, not just the local tree.
- `npm run icons`: regenerate app icons from `scripts/generate-icons.mjs`
- DB tests: `npx supabase test db` (Phase 3)

## Layout
`src/app` routes (thin) · `src/features/<feature>` actions/queries/schemas/components · `src/components` shared UI (`ui/` = shadcn) · `src/domain` pure money logic (no framework imports) · `src/lib` integrations (supabase, env, auth DAL) · `src/types` shared/generated types · `supabase/migrations` SQL · `docs/` specs.

## Non-negotiable rules
- **Money:** integer minor units only; never floats, `parseFloat`, `*100` or `toFixed` for money. Parse input as strings. Splits sum exactly to the total. Deterministic rounding (see docs/ARCHITECTURE.md §6). One currency per group; never add amounts across currencies.
- **Security:** the DB is the security boundary (RLS on every table; financial writes only through `security definer` RPCs with `search_path = ''`). Server actions re-verify the session and membership. The service-role key is used only in `src/lib/supabase/admin.ts` (`server-only`). Never put user data in `use cache` / `use cache: remote`. Service worker caches static assets only. Don't log amounts, descriptions, emails or tokens.
- **Data:** fictional data only (`@example.test`). Soft deletes and append-only activity logs; never hard-delete financial rows.
- **Permissions:** expenses and settlements can be edited or deleted only by their creator (no admin override), checked in both the server and the DB. Settlement payer, receiver, group and currency are immutable.
- **UI:** use semantic tokens (`primary`, `highlight`, `positive`, `negative`, `muted-foreground`), never raw hex values in components. Amber (`highlight`) is fill-only, never text on white. Money is never shown by colour alone (add words and a +/− sign); use `tabular-nums`. Mobile-first at 360 px; dark mode follows the OS. See docs/ARCHITECTURE.md §10.
- **Git:** `feature/*` → PR → `main`; no `develop` branch; one PR per phase. CI job `verify` (lint, typecheck, build) runs on PRs to main, pushes to main and manual runs; its name is a required check, so never rename it. Actions are pinned to commit SHAs.
- **Process:** one phase at a time (docs/ROADMAP.md); verify the branch and a clean tree before editing; explain the plan before editing files; no new dependency without a reason and approval; run `npm run check` at phase end; keep docs current. **Claude never commits, pushes, merges or deploys; the owner does all Git operations.** No paid services. Stay inside this project folder.

## Docs
docs/PRD.md (scope, permissions, acceptance criteria) · docs/ARCHITECTURE.md (structure, money rules, CI, design system) · docs/DATABASE.md (schema, RLS, RPCs) · docs/SECURITY.md · docs/ROADMAP.md
