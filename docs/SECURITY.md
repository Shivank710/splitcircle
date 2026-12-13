# SplitCircle — Security

Status: Draft for review · Phase 0 · Last updated 2026-12-13

## 1. What we protect, and from whom
| Asset | Threat |
|---|---|
| Group financial data | Another signed-in user reading or changing a group they don't belong to (the #1 risk) |
| Accounts | Credential stuffing, session theft |
| Invitation links | Guessing, replay after revocation or expiry |
| Financial integrity | Tampered requests (wrong totals, fake participants), double submits, race conditions |
| Secrets | Service-role key leaking into the browser bundle or git |

Out of scope: real payments (none exist), so there is no payment fraud surface.

## 2. Defence in depth
1. **UI:** hides actions the user can't perform. This is convenience only, never security.
2. **Next.js server:** verifies the JWT (`getClaims`/`getUser`), validates with Zod, and checks membership in the DAL.
3. **Postgres:** RLS on every table. Financial writes happen only through `security definer` RPCs that re-check permissions. Constraints and deferred triggers enforce the money invariants.

Any single layer failing must not expose data. Layer 3 alone must be sufficient, because the Expo app will call Supabase directly.

## 3. Secrets and configuration
- Secrets live only in `.env.local` (git-ignored via `.env*`) and, later, in Vercel environment variables. A committed `.env.example` lists variable names with no values.
- Browser-safe variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or the newer publishable key). Their safety depends entirely on RLS being correct.
- `SUPABASE_SERVICE_ROLE_KEY` (or secret key): **never** prefixed `NEXT_PUBLIC_`. It is imported only in `src/lib/supabase/admin.ts`, which starts with `import 'server-only'` so a client import fails the build. It is used for exactly one job: deleting the auth user during account deletion.
- `src/lib/env.ts` validates variables with Zod at startup and fails fast if any are missing.
- Never paste real keys into chat, docs, tests, screenshots or commit messages.

## 4. Authentication and sessions
- Supabase Auth with email and password, plus mandatory email confirmation. Minimum password length 10 characters; Supabase's leaked-password check is enabled if available on the free tier.
- Sessions live in httpOnly, Secure, SameSite=Lax cookies managed by `@supabase/ssr`. `src/proxy.ts` refreshes them.
- Auth error messages are generic, so they don't reveal whether an account exists.
- Rate limiting: rely on Supabase Auth's built-in limits for the beta.
- Redirect targets after login are restricted to same-origin relative paths, to prevent open redirects.

## 5. Authorization rules (summary)
The permission matrix is in PRD §5. RLS and RPC enforcement is described in DATABASE.md §4. Non-negotiables:
- No `authenticated` INSERT, UPDATE or DELETE grants on financial tables.
- Every `security definer` function sets `search_path = ''`, checks `auth.uid()`, and is not executable by `anon` or `public`.
- Every server action re-authorises. Never trust an id from the form (e.g. `groupId`) without a membership check.
- Expense and settlement edit/delete: **creator only, with no admin override**. This is checked in the server action and again in the RPC. Settlement payer, receiver, group, currency and creator are immutable, enforced by the RPC signature plus a trigger (DATABASE.md §3, §6).
- Return DTOs, not raw rows. Never return emails of other users.

## 6. Invitations
- Token: 32 bytes from `crypto.getRandomValues`, base64url-encoded in the URL. Only its SHA-256 hash is stored.
- Expires after 7 days, single use, revocable. Lookup runs in an RPC that compares hashes.
- The invite preview shows only the group name, inviter display name and member count.
- The invalid, expired and revoked states return the same neutral message.

## 7. Financial integrity
- All money is integer minor units. Floats are banned in money code (enforced by review and tests).
- Atomic RPC transactions, a per-group row lock, idempotency keys (`client_request_id`) and optimistic locking (`version`).
- The deferred sum-invariant trigger makes an unbalanced expense impossible to commit.
- History is preserved: soft deletes plus an append-only `activity_logs` table with before/after snapshots.

## 8. Logging and privacy
- **Never log:** amounts, descriptions, notes, balances, emails, tokens, JWTs, cookies, request bodies or full database error payloads.
- Log only: event name, request id, user id (UUID), group id, error code.
- Production error responses carry a stable code and a friendly message, never a stack trace or SQL text.
- No third-party analytics or trackers in the beta.
- **Data minimisation:** profiles hold no email. Exports include only data the user can already see.

## 9. PWA and caching
- The service worker caches **only** static, public assets: `/_next/static/*`, icons, fonts, and an offline fallback page.
- **Never cached:** HTML navigations for authenticated routes, server action or RSC responses, `/api/*`, and any Supabase request. Navigations use a network-only strategy with an offline fallback.
- On logout, the client clears any in-memory state. The service worker holds nothing private, so it has nothing to clear.
- Next.js `use cache` / `use cache: remote` are never used for user-specific data (ARCHITECTURE.md §4).

## 10. HTTP hardening (Phase 11)
Security headers set in `next.config.ts`: `Content-Security-Policy` (self + Supabase origin), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `frame-ancestors 'none'`.

## 11. Testing access control
- **pgTAP (database):** for every table and RPC, act as each of these personas: anon, an unrelated signed-in user, a former member, a member and an admin. Assert the allowed and denied results for each.
- **Playwright (E2E):** a multi-account flow, in which Alice creates a group and invites Bob, Carol (not invited) cannot see it via URL or API, and Bob leaving makes Bob lose access.
- **Unit:** Zod schemas reject malformed input.
- Use only fictional data (`@example.test` emails) in development and tests.

## 12. Dependencies and process
- Add a dependency only with a stated reason. Prefer platform APIs.
- Run `npm audit` at each phase end and review lockfile diffs.
- Run a security review (Claude `/security-review` or manual) before the beta launch and before any production deploy.
- Never deploy, enable paid services or push without owner approval.
- CI (from Phase 1) runs with `contents: read` permissions and no secrets. Merging to `main` requires green CI, enforced by a GitHub ruleset (ARCHITECTURE.md §8).
- **The repository is public.** Assume attackers have read every line of code, SQL and documentation. Protection comes from RLS, server checks and secret keys, never from hiding code. Never use `pull_request_target`. Keep secret scanning with push protection and Dependabot alerts enabled.
