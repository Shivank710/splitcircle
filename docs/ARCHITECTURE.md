# SplitCircle — Architecture

Status: Living document · Updated in Phase 1 · Last updated 2026-12-13

## 1. Stack (as installed)

| Concern | Choice | Notes |
|---|---|---|
| Runtime | Node.js **26** (LTS) | `.nvmrc` = `26` pins the **major version only**; any 26.x patch works, and CI installs the latest 26.x. Verified against every installed package's `engines` range (Next ≥20.9, Vite ≥22.12, Vitest ≥26, ESLint ≥24). |
| Framework | Next.js **16.5** (App Router, Turbopack) | `cacheComponents` and `partialPrefetching` are enabled in `next.config.ts`. Read `node_modules/next/dist/docs/` before relying on older patterns. |
| UI | React 19.3, Tailwind CSS 4.3, shadcn/ui (`base-nova` style on Base UI), Lucide | `cn` (shadcn's class merger) replaces clsx + tailwind-merge. |
| Validation | Zod 4 | Used for every server boundary. |
| Database / Auth | Supabase Postgres + Supabase Auth | Packages are not installed yet (Phase 3/4). |
| Tests | Vitest 5 (configured in `vitest.config.mts`), Playwright (to add in Phase 4) and pgTAP via Supabase CLI | Vite 8 resolves the `@/` alias natively (`resolve.tsconfigPaths: true`); no plugin. The config is `.mts` so it loads as ESM without setting `"type": "module"` for the whole project. |
| Hosting | GitHub, Vercel | No deploys without approval. |

## 2. The big picture

```
 Browser (Next.js pages)          Future: Expo app (iOS/Android)
        │  Server Actions / RSC              │
        ▼                                    │
 Next.js server (Vercel)                     │
  - verifies session (JWT)                   │
  - validates input (Zod)                    │
  - uses src/domain to compute splits        │
  - calls Supabase with the USER's token ────┤
        ▼                                    ▼
 Supabase Postgres  ◄── security boundary ──►
  - Row Level Security (who can read which rows)
  - RPC functions for every financial write (atomic, idempotent, permission-checked)
  - constraints and triggers enforce invariants (splits sum to total, membership)
```

**Key decision: the database is the final security boundary, not the Next.js server.**
The Expo app will talk to Supabase directly, without going through Next.js. Every rule that matters (who can see a group, who can edit an expense, splits must sum to the total) therefore lives in Postgres as RLS policies, constraints and functions. Next.js adds a friendly first layer: validation, nice error messages, and redirects.

> **Salesforce analogy:** Supabase RLS works like Org-Wide Defaults set to *Private* plus sharing rules: a row is visible only if a policy grants it, whatever the client is (UI, API or mobile). The RPC functions work like an Apex service class that is the *only* way to write a record. We remove direct Create/Edit/Delete on the financial tables (like removing object CRUD from a profile) and expose only methods that check permissions themselves.

## 3. Folder structure

Folders are created only when their first real file arrives; there are no empty placeholder folders. Items marked *(exists)* are present as of Phase 1.

```
.github/                        # (exists) workflows/ci.yml, dependabot.yml
scripts/
  generate-icons.mjs            # (exists) zero-dependency icon generator (npm run icons)
src/
  app/                          # Routes only: thin pages that compose features
    page.tsx, layout.tsx        # (exists) branded placeholder; moves into (marketing)/ in Phase 4
    icon.svg, favicon.ico, apple-icon.png   # (exists) generated app icons
    globals.css                 # (exists) design tokens (§10)
    (marketing)/page.tsx        # Public landing
    (auth)/login | signup | forgot-password | reset-password
    auth/callback/route.ts      # Supabase email-confirm / reset callback
    (app)/layout.tsx            # Authenticated shell (bottom nav on mobile)
    (app)/dashboard/page.tsx
    (app)/groups/new/page.tsx
    (app)/groups/[groupId]/     # page (expenses), balances/, activity/, settings/
    (app)/groups/[groupId]/expenses/new | [expenseId]/edit
    (app)/invite/[token]/page.tsx
    (app)/settings/             # profile, export, delete-account
    api/export/route.ts         # JSON download (route handler)
    manifest.ts                 # PWA manifest (Phase 10)
  proxy.ts                      # Next 16 replacement for middleware.ts: refreshes Supabase session cookie
  components/
    ui/                         # (exists) shadcn primitives (generated, lightly edited)
    brand/                      # (exists) BrandMark, BrandLogo
    layout/                     # AppShell, BottomNav, PageHeader
    shared/                     # MoneyAmount, MemberAvatar, EmptyState, ConfirmDialog
  features/                     # One folder per feature; owns its UI + server code
    auth/ groups/ invitations/ expenses/ settlements/ balances/ activity/ account/
      actions.ts                # 'use server' mutations → Zod → DAL → supabase.rpc()
      queries.ts                # 'server-only' reads
      schemas.ts                # Zod schemas shared by form and action
      components/               # Feature-specific components
  domain/                       # Pure TypeScript. No React, Next, Supabase or I/O.
    money/                      # currency table, parse, format, guards
    splits/                     # equal, exact, percentage
    balances/                   # net balances, settlement suggestions
    (*.test.ts colocated)
  lib/
    supabase/ server.ts | browser.ts | proxy.ts | admin.ts (server-only, service role)
    auth/dal.ts                 # getCurrentUser(), requireActiveMember(groupId)
    env.ts                      # Zod-validated environment variables
  types/
    database.ts                 # Generated: `supabase gen types typescript`
supabase/
  config.toml
  migrations/                   # Timestamped SQL, append-only once shared
  seed.sql                      # Fictional development data only
  tests/                        # pgTAP: RLS + RPC tests
tests/e2e/                      # Playwright (multi-account flows)
docs/
```

Dependency direction: `app → features → (domain, lib, components)`. `domain` imports nothing from the project. Nothing in `components/ui` imports from `features`.

> **Salesforce analogy:** `src/domain` is like a pure Apex utility class with no SOQL or DML. You can unit-test it thoroughly without creating any records. `features/*/actions.ts` are like `@AuraEnabled` controller methods, and `components` are like LWCs.

## 4. Rendering, data and caching (Next 16 specifics)

- **Server Components by default.** Pages fetch data on the server with the user's session. Client Components (`'use client'`) are used only for interactive forms and widgets.
- **Mutations use Server Actions.** Every action follows the same order: (1) verify the session, (2) parse input with Zod, (3) run domain calculations, (4) call a Postgres RPC with the user's token, (5) `revalidatePath` / `refresh`, (6) return a typed result with no raw database errors.
- **Cache Components is enabled.** That has consequences:
  - Reading cookies or the session must happen inside a `<Suspense>` boundary. The page's static shell (layout, nav) renders instantly and private data streams in.
  - **Never put user-specific data inside `'use cache'` or `'use cache: remote'`.** Those caches are shared on the server across users. User data is either uncached, or uses `'use cache: private'`, which is kept per browser only. This is a security rule, not just a performance tip.
- **Session handling:** `@supabase/ssr` stores the session in httpOnly cookies, and `src/proxy.ts` refreshes it. Server code verifies identity with `supabase.auth.getClaims()` / `getUser()`. It never trusts an unverified `getSession()` result for authorization. The proxy only does optimistic redirects; real checks happen in the DAL and in the database.
- **Data Access Layer (`lib/auth/dal.ts`):** the single place that answers "who is the user and can they access group X". Reads return DTOs (only the fields the UI needs).

## 5. Writes: atomic and idempotent

The Supabase JS client cannot run a multi-statement transaction. Every financial write is therefore a **Postgres function (RPC)**. A function runs as one transaction: if any statement fails, everything rolls back.

| RPC | Purpose |
|---|---|
| `create_group(name, currency)` | Group + creator as admin + activity log |
| `create_invitation(group_id)` / `revoke_invitation(id)` / `accept_invitation(token)` / `get_invitation_preview(token)` | Invitations |
| `create_expense(payload, client_request_id)` | Expense + splits + activity |
| `update_expense(expense_id, expected_version, payload)` | Replace splits, bump version, log before/after |
| `delete_expense(expense_id)` | Soft delete + activity |
| `create_settlement(payload, client_request_id)` | Settlement + activity |
| `update_settlement(id, expected_version, amount, date, note, payment_method)` | Creator only; editable fields only; log before/after |
| `delete_settlement(id, expected_version)` | Creator only; soft delete + activity |
| `leave_group`, `remove_member`, `set_member_role`, `rename_group`, `archive_group` | Membership |
| `get_group_balances(group_id)` | Authoritative per-member net balance (read) |
| `delete_my_account_data()` | Anonymise profile, end memberships (called by the server before the auth user is deleted) |

- **Idempotency:** the client generates a UUID `client_request_id` when a form opens. The database has a unique constraint on `(created_by, client_request_id)`, so a retry returns the existing record instead of creating a duplicate. Deleting an already-deleted record succeeds without changing anything.
- **Concurrency:** expenses and settlements carry a `version` integer. An update with a stale `expected_version` fails, and the UI asks the user to refresh. This is optimistic locking.
- **Split computation:** the server action computes shares with `src/domain`. The RPC receives an explicit share per participant and **re-validates the invariants**: sum equals total, shares are non-negative, participants are active members, percentages sum to 10 000 bp. The database therefore never trusts the client, and the rounding algorithm exists only in TypeScript, shared later with the Expo app.

> **Salesforce analogy:** an RPC is like an Apex method that uses `Database.setSavepoint()` and rolls back on any error: all or nothing. `client_request_id` works like an External ID used for upserts, so replaying the same call cannot create a duplicate.

## 6. Financial calculation rules (src/domain)

### 6.1 Representation
- Amounts are integers in **minor units** (`amount_minor`): INR 12.34 is `1234`, JPY 500 is `500`.
- TypeScript uses `number`. Every function asserts `Number.isSafeInteger`. The maximum single amount is `MAX_AMOUNT_MINOR = 99_999_999_999` (about 10¹¹). Percentage maths multiplies by at most 10 000, which stays below 2⁵³, so `bigint` is not needed. Postgres stores amounts as `bigint`.
- **Floats are forbidden for money:** no `parseFloat`, no `* 100`, no `toFixed` maths. User input is parsed **as a string**: an optional sign is rejected, the digits, separator and up to `exponent` decimals are checked, then the minor units are built by string concatenation and `parseInt`.
- **Supported currencies** come from a small table with ISO 4217 code and minor-unit exponent. Confirmed list: INR, USD, EUR, GBP, AUD, CAD, SGD, AED, MYR (2 decimals) and JPY (0 decimals). Display uses `Intl.NumberFormat` with the currency code. Formatting is display-only and never fed back into maths.

### 6.2 Deterministic ordering
Wherever ties must be broken, participants are ordered by **profile UUID ascending (lowercase string compare)**. Postgres orders UUIDs the same way, so TypeScript and SQL agree.

### 6.3 Equal split
```
n = participants.length (≥ 1)
base = floor(total / n);  remainder = total − base·n   (0 ≤ remainder < n)
first `remainder` participants in UUID order get base + 1, the rest get base
```
Example: 1000 split among 3 gives [334, 333, 333].

### 6.4 Exact split
The user enters each participant's share as text, parsed to minor units. Shares must be ≥ 0 and `Σ shares === total`. Otherwise validation fails and reports the signed difference. No rounding is involved.

### 6.5 Percentage split (largest-remainder method)
Percentages are entered with up to 2 decimals and stored as **basis points** (`bp`, 100.00% = 10 000). Rule: Σ bp = 10 000 and each bp is ≥ 0.
```
raw_i   = total · bp_i            (integer)
share_i = floor(raw_i / 10000);   frac_i = raw_i mod 10000
leftover = total − Σ share_i      (0 ≤ leftover < n)
give +1 to the `leftover` participants with the largest frac_i (ties → UUID order)
```
Example: 1000 at 33.33 / 33.33 / 33.34 gives raw [3 333 000, 3 333 000, 3 334 000], floors [333, 333, 333], leftover 1, which goes to the 33.34% participant: [333, 333, 334].

### 6.6 Net balances
For each member: `net = Σ paid − Σ own shares + Σ settlements paid − Σ settlements received`, counting only non-deleted rows in one group (so one currency).
`net > 0` means the group owes them; `net < 0` means they owe. **Invariant: Σ net = 0.**
`get_group_balances` in SQL is the authoritative figure. `computeNetBalances` in TypeScript implements the same rule and serves as the test oracle.

### 6.7 Settlement suggestions (greedy)
1. Split members into creditors (net > 0) and debtors (net < 0).
2. Sort each list by absolute amount descending, with ties broken by UUID ascending.
3. Repeatedly match the top debtor with the top creditor, transfer `min(|d|, c)`, drop whoever reaches zero, and keep the lists sorted.

This gives at most n − 1 transfers and is deterministic. It does not always find the absolute minimum number of transfers (that problem is NP-hard), which is acceptable for small groups.

### 6.8 Test requirements for the domain
- Table-driven cases for each function, including: 1 participant, totals smaller than n, prime totals, the maximum amount, 0-decimal currencies, ties in remainders, and invalid input (empty participants, duplicate participants, bp ≠ 10 000, negatives, unsafe integers).
- Invariant loops (seeded pseudo-random, no extra dependency) run thousands of generated cases and assert that shares sum to the total, the difference between equal shares is ≤ 1, balances sum to zero, and applying the suggestions zeroes every balance.
- Target: **100% branch coverage** of `src/domain`.

## 7. Future platforms
- **PWA (Phase 10):** `app/manifest.ts`, icons, and a hand-written service worker that caches **static assets only** (`/_next/static/*`, icons, an offline page). Navigations and API calls are network-only. No push notifications in the MVP.
- **Expo:** reuses Supabase Auth, the RLS policies and the RPCs unchanged. `src/domain` is pure, so it can move to a shared package (`packages/domain`) when a monorepo is introduced. Don't build the monorepo before it is needed.

## 8. Branching and continuous integration

### Branching (feature → main, no `develop`)
- `main` is always releasable. All work happens on short-lived branches (`feature/…`, `fix/…`, `docs/…`, `chore/…`), merged through a pull request into `main`. The branch is deleted after merge.
- Commits and PRs are created only when the owner asks. Nothing is pushed without approval.
- Production deploys (Phase 11, with approval) come only from `main`.

### CI workflow (implemented in Phase 1, not before)
File: `.github/workflows/ci.yml`.

| Setting | Value | Why |
|---|---|---|
| Triggers | `pull_request` to `main` (opened, synchronize, reopened); `push` to `main`; `workflow_dispatch` | PR updates are checked; ordinary feature-branch pushes **without** a PR don't run CI, so there are no duplicate runs |
| Runner | `ubuntu-latest` (standard GitHub-hosted) | Free tier; no paid larger runners |
| Node | `actions/setup-node` with `node-version-file: .nvmrc` (major `26`), `cache: npm`, `npm ci` | Same major version locally and in CI; fast installs from the lockfile |
| Action pinning | `actions/checkout` and `actions/setup-node` pinned to **full commit SHAs** of GitHub-verified release commits, with a version comment (`# v7.0.1`, `# v7.2.0`); `persist-credentials: false` on checkout | A moved or hijacked tag can't change what runs; the job holds no reusable Git token |
| Updates | `.github/dependabot.yml`: `github-actions` ecosystem, **monthly**, at most 5 open PRs, no auto-merge. npm version updates are deferred to a later phase | SHA pins stay current through reviewed PRs |
| Concurrency | `group: ci-${{ github.workflow }}-${{ github.event.pull_request.number \|\| github.ref }}`, `cancel-in-progress` **only for PRs** | A new push to a PR cancels the outdated run; runs on `main` always finish |
| Timeout | `timeout-minutes: 15` per job | Stops hung jobs burning minutes |
| Permissions | `contents: read` | Least privilege |
| Secrets | None. The build must not need real secrets (CI uses placeholder public env values) | No secrets in CI |

**Checks grow with the app:**
| Phase | Added CI step |
|---|---|
| 1 | `npm run lint`, `npm run typecheck`, `npm run build` |
| 2 | `npm test` (Vitest) + coverage threshold on `src/domain` |
| 3 | `supabase start` + `supabase test db` (pgTAP RLS/RPC tests; uses Docker on the runner) as a separate job |
| 4+ | Playwright E2E against a local Supabase + production build, as a separate job |

**Required status checks.** The repository is **public** (since 2026-12-13), so GitHub Free can enforce a ruleset on `main`. Configure it at the end of Phase 1, after the workflow has run once, because a check must have run before it can be selected as required. The owner applies it in the GitHub settings:
- Require a pull request before merging (no direct pushes to `main`).
- Require the CI status checks to pass, and require the branch to be up to date before merging.
- Block force pushes and deletion of `main`.

Before the first production deploy, configure Vercel to promote to production only after the GitHub checks pass, if the free Vercel plan supports it (verify in Phase 11).

**Cost.** Standard GitHub-hosted runners are free for public repositories, so this setup needs no paid services.

**Public-repo safeguards.**
- Anyone can read the code and docs. Security therefore must never depend on secrecy of the code (see SECURITY.md).
- Never use the `pull_request_target` trigger. With plain `pull_request`, runs triggered by pull requests from forks get a read-only token and no secrets.
- Keep `.env*` ignored. Enable GitHub's free **secret scanning with push protection** and **Dependabot alerts** (owner action in the repository's security settings).
- Only fictional data goes into seeds, tests, fixtures and screenshots.

## 9. Decision log
| # | Decision | Why |
|---|---|---|
| D1 | DB (RLS + RPC) is the security boundary | Mobile clients bypass Next.js |
| D2 | Financial tables have no direct client writes | One audited path; atomic transactions |
| D3 | Integer minor units, `number` with a safe-integer cap | No float errors; JSON-friendly |
| D4 | Rounding lives in TypeScript; the DB checks invariants | One algorithm, still DB-enforced correctness |
| D5 | Soft delete + append-only activity log with snapshots | Auditable history without an extra revisions table |
| D6 | Profile rows outlive auth users (anonymised) | Shared financial history stays valid after account deletion |
| D7 | Local Supabase (Docker) for development | Free, disposable, no cloud DB until approved |
| D8 | Expenses and settlements: creator-only edit/delete, no admin override | Owner decision; simple and predictable trust model |
| D9 | Settlement payer, receiver, group and currency are immutable | Changing parties is a different settlement: delete and recreate keeps the audit trail clear |
| D10 | CI on PRs to `main`, pushes to `main` and manual runs; feature → main branching | Catches problems before merge without duplicate runs |
| D11 | Dark mode follows the OS (`prefers-color-scheme`); no theme library | Zero dependencies; a manual toggle can be added later without changing tokens |
| D12 | Brand colours are semantic tokens in `globals.css`; components never hard-code hex values (except the brand mark) | One place to keep contrast correct in both themes |
| D13 | Icons generated by a committed zero-dependency script | Reproducible binary assets; Phase 10 reuses it for PWA sizes |

## 10. Design system (Phase 1)

### Colour tokens
Defined in `src/app/globals.css` and exposed as Tailwind utilities (`bg-primary`, `text-positive`, …). WCAG 2.2 contrast ratios were measured, not estimated:

| Token | Light | Dark | Use | Contrast |
|---|---|---|---|---|
| `primary` / `primary-foreground` | `#4F46E5` / white | `#818CF8` / `#1E1B4B` | Buttons, links, focus ring, brand emphasis | Light 6.29:1 (both as text on white and white on indigo). Dark 6.64:1 on background, 5.36:1 button text. `#4F46E5` on the dark background is only 3.15:1, hence the lighter dark-mode indigo |
| `highlight` / `highlight-foreground` | `#F59E0B` / `#451A03` | same | Amber accent: badges, highlights (fills only) | 6.97:1. **Never amber text on white** (2.15:1) |
| `positive` | `#047857` (emerald-700) | `#34D399` (emerald-400) | Money owed **to** the user | 5.48:1 / 9.33:1 |
| `negative` | `#B91C1C` (red-700) | `#F87171` (red-400) | Money the user **owes** | 6.47:1 / 6.48:1 |
| `muted-foreground` | `#737373` | `#A1A1A1` | Secondary text | 4.74:1 / 6.94:1 |

shadcn's own `accent` token is a subtle hover surface; it is *not* the brand amber. Use `highlight` for amber.

### Rules
- **Money is never shown by colour alone:** always pair the colour with words ("owes you" / "you owe") and a sign (+/−). This keeps amounts readable for colour-blind users.
- Amounts use `tabular-nums` so digits align in lists. Formatting comes from `src/domain` (Phase 2), never hand-built strings in components.
- **Typography:** Geist Sans for UI and headings (`font-sans` / `font-heading`), Geist Mono for code. Headings use `font-semibold tracking-tight`. Body text is `text-sm`–`text-lg`; secondary text uses `text-muted-foreground`.
- **Layout:** mobile-first at 360 px, single column; two columns from `lg` (1024 px). Content max width is `max-w-5xl`. Touch targets are at least 44 px once interactive controls arrive.
- **Dark mode:** automatic via `prefers-color-scheme`. `viewport.colorScheme = "light dark"` and a `theme-color` per scheme are set in `layout.tsx`.
- **Brand mark:** a circle split into a white half and an amber half on an indigo rounded square (64-unit grid). It is defined in `scripts/generate-icons.mjs` (icons) and `src/components/brand/brand-logo.tsx` (inline SVG), which must stay in sync. Regenerate the icons with `npm run icons`.
- **Search engines:** `robots: noindex, nofollow` while the beta is invitation-only.
