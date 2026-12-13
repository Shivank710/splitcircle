# SplitCircle

A mobile-first web app for sharing expenses with friends, roommates, couples and travel groups: record who paid, split costs fairly, see who owes whom, and record repayments.

> **Status:** early development, in an invitation-only personal beta. SplitCircle **never processes payments or moves real money**; it only records them.

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · Lucide · Zod · Supabase (Postgres, Auth, Row Level Security; from Phase 3) · Vitest · Playwright (from Phase 4) · GitHub Actions · Vercel.

## Prerequisites

- **Node.js 26** (LTS). `.nvmrc` pins the **major version only** (`26`): any 26.x patch release works, and CI uses the latest 26.x.
- npm (bundled with Node).
- Git.
- Docker Desktop: not needed yet; required from Phase 3 to run Supabase locally.

Development happens on Windows (PowerShell or Git Bash), but the scripts are cross-platform.

## Getting started

```bash
npm ci            # install exact dependency versions from package-lock.json
npm run dev       # start the dev server on http://localhost:3000
```

No environment variables are needed yet. `.env.example` documents the variables that later phases will need; copy it to `.env.local` (git-ignored) when the time comes. Never commit real values.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types (`next typegen`), then type check (`tsc --noEmit`) |
| `npm test` / `npm run test:watch` | Unit tests (Vitest) |
| `npm run check` | Lint, type check, tests and build: run before opening a pull request |
| `npm run icons` | Regenerate the app icons from `scripts/generate-icons.mjs` |

## Project structure

```
src/app         routes (thin pages)            src/domain   pure money logic (Phase 2)
src/components  shared UI (ui/ = shadcn)        src/lib      integrations and utilities
src/features    feature modules (Phase 4+)      supabase/    migrations and DB tests (Phase 3)
docs/           product, architecture, database, security and roadmap docs
```

## Documentation

- [Product requirements](docs/PRD.md): scope, permissions, acceptance criteria
- [Architecture](docs/ARCHITECTURE.md): structure, money rules, CI, design system
- [Database](docs/DATABASE.md): schema, Row Level Security, database functions
- [Security](docs/SECURITY.md)
- [Roadmap](docs/ROADMAP.md)

## Contributing workflow

`feature/*` branch → pull request → `main` (no `develop` branch). CI (lint, type check, build) must pass before merging. All development data is fictional.
