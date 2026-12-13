# SplitCircle — Database Design

Status: Draft for review · Phase 0 · Last updated 2026-12-13
Target: Supabase Postgres (local via Supabase CLI first). Migrations go in `supabase/migrations/`.

## 1. Conventions
- Primary keys: `uuid default gen_random_uuid()`, except `profiles.id`, which equals `auth.users.id`.
- Timestamps: `created_at timestamptz not null default now()`. Mutable tables also have `updated_at`, maintained by a trigger.
- Money: `bigint` minor units, `check (amount_minor between 1 and 99999999999)`.
- Currency: `char(3)`, `check (currency ~ '^[A-Z]{3}$')`, limited to the supported list by the app and a check constraint.
- Enumerations: `text` + `check (... in (...))`. Postgres enums are harder to change in migrations.
- Soft delete: `deleted_at timestamptz null, deleted_by uuid null`.
- All objects live in `public`. Helper and RPC functions use `security definer set search_path = ''` and fully qualified names.
- Migrations are append-only once shared. Fix mistakes with a new migration.

## 2. Entity relationships

```mermaid
erDiagram
  profiles ||--o{ group_members : "is"
  groups ||--o{ group_members : has
  groups ||--o{ invitations : has
  groups ||--o{ expenses : has
  expenses ||--|{ expense_splits : "split into"
  groups ||--o{ settlements : has
  groups ||--o{ activity_logs : records
  group_members ||--o{ expenses : "pays (group_id, paid_by)"
  group_members ||--o{ expense_splits : "owes (group_id, profile_id)"
  group_members ||--o{ settlements : "from / to"
```

Composite foreign keys `(group_id, profile_id) → group_members(group_id, profile_id)` guarantee at the database level that payers, participants and settlement parties are (or were) members of **that** group.

## 3. Tables

### profiles
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | = `auth.users.id` at signup. **No FK with cascade** (see D6) |
| display_name | text | not null, 1–50 chars, trimmed |
| avatar_url | text | null |
| deleted_at | timestamptz | null; set when the account is deleted (row anonymised) |
| created_at, updated_at | timestamptz | |

Created by a `security definer` trigger on `auth.users` insert. Email is **not** copied here; it stays in `auth.users`, which limits PII exposure.

> **Why no cascading FK to auth.users?** If deleting a login deleted the profile, every expense that person paid would lose its payer. This is the same reason Salesforce lets you *deactivate* Users rather than delete them. On account deletion we anonymise the profile (`display_name = 'Deleted user'`, `avatar_url = null`, `deleted_at = now()`) and then delete the auth user.

### groups
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| name | text | not null, 1–100 chars |
| currency | char(3) | not null, **immutable** (trigger rejects updates) |
| created_by | uuid → profiles | not null |
| archived_at | timestamptz | null; archived groups reject financial writes |
| created_at, updated_at | | |

### group_members
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| group_id | uuid → groups | not null |
| profile_id | uuid → profiles | not null |
| role | text | `admin` \| `member` |
| status | text | `active` \| `left` \| `removed` |
| joined_at | timestamptz | not null |
| left_at | timestamptz | null; required when status ≠ active |

`unique (group_id, profile_id)`. Re-joining reactivates the same row. Index `(profile_id, status)` for "my groups" queries and the RLS helpers.

### invitations
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| group_id | uuid → groups | not null |
| token_hash | bytea | not null, unique; SHA-256 of a 32-byte random token |
| created_by | uuid → profiles | not null |
| status | text | `pending` \| `accepted` \| `revoked` |
| expires_at | timestamptz | not null, default now() + 7 days |
| accepted_by | uuid → profiles | null |
| accepted_at | timestamptz | null |
| created_at | | |

The raw token appears only in the link and is never stored. A link is expired when `status = 'pending' and expires_at < now()`; there is no background job.

### expenses
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | `unique (id, group_id)` (target of the splits' composite FK) |
| group_id | uuid → groups | not null |
| description | text | 1–200 chars |
| amount_minor | bigint | 1 … 99 999 999 999 |
| currency | char(3) | must equal the group's currency (trigger) |
| paid_by | uuid | FK `(group_id, paid_by) → group_members(group_id, profile_id)` |
| split_method | text | `equal` \| `exact` \| `percentage` |
| expense_date | date | not null (the user's calendar date) |
| notes | text | null, ≤ 500 chars |
| version | integer | not null default 1 (optimistic locking) |
| client_request_id | uuid | not null; `unique (created_by, client_request_id)` |
| created_by | uuid → profiles | not null |
| updated_by | uuid → profiles | null until first edit |
| deleted_at, deleted_by | | soft delete |
| created_at, updated_at | | |

Index `(group_id, expense_date desc) where deleted_at is null`.

### expense_splits
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| expense_id | uuid | FK `(expense_id, group_id) → expenses(id, group_id)` |
| group_id | uuid | denormalised for the composite FKs and RLS |
| profile_id | uuid | FK `(group_id, profile_id) → group_members` |
| share_minor | bigint | ≥ 0 |
| percent_bp | integer | null; 0–10 000; required when method = percentage |
| | | `unique (expense_id, profile_id)` |

**Sum invariant:** a `DEFERRABLE INITIALLY DEFERRED` constraint trigger on `expenses` and `expense_splits` checks at commit that, for every non-deleted expense touched, `Σ share_minor = amount_minor`, at least one split exists, and (for percentage) `Σ percent_bp = 10000`. Even a buggy RPC therefore cannot commit an unbalanced expense.

### settlements
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| group_id | uuid → groups | not null |
| from_profile_id | uuid | payer; FK `(group_id, from_profile_id) → group_members` |
| to_profile_id | uuid | receiver; FK `(group_id, to_profile_id) → group_members` |
| amount_minor | bigint | 1 … 99 999 999 999 |
| currency | char(3) | equals the group's currency |
| settled_on | date | not null |
| note | text | null, ≤ 200 chars |
| payment_method | text | null; `cash` \| `bank_transfer` \| `upi` \| `card` \| `other` (informational only) |
| version | integer | not null default 1 (optimistic locking) |
| client_request_id | uuid | `unique (created_by, client_request_id)` |
| created_by | uuid → profiles | not null |
| updated_by | uuid → profiles | null until first edit |
| deleted_at, deleted_by | | soft delete |
| created_at, updated_at | | |

`check (from_profile_id <> to_profile_id)`. Index `(group_id, settled_on desc) where deleted_at is null`.

**Immutable columns:** a `before update` trigger raises an error if `group_id`, `from_profile_id`, `to_profile_id`, `currency`, `created_by`, `client_request_id` or `created_at` change. It also raises an error for any update to a row whose `deleted_at` is already set. A wrong payer or receiver therefore always means delete and re-create. The same trigger pattern protects `expenses` (`group_id`, `currency`, `created_by`, `client_request_id`, `created_at`).

### activity_logs (append-only)
| Column | Type | Rules |
|---|---|---|
| id | uuid PK | |
| group_id | uuid → groups | null for account-level events |
| actor_id | uuid → profiles | not null |
| action | text | e.g. `group.created`, `member.joined`, `member.left`, `member.removed`, `member.role_changed`, `invitation.created`, `invitation.revoked`, `expense.created`, `expense.updated`, `expense.deleted`, `settlement.created`, `settlement.updated`, `settlement.deleted` |
| entity_type | text | `group` \| `member` \| `invitation` \| `expense` \| `settlement` |
| entity_id | uuid | |
| payload | jsonb | snapshot: `{ before, after }` for updates. Never contains emails, tokens or token hashes |
| created_at | | |

Index `(group_id, created_at desc)`. Rows are written only by RPCs inside the same transaction. No update or delete is granted to any client role.

## 4. Privileges and Row Level Security

RLS is **enabled on every table**. The `anon` role gets no table access. For `authenticated`:

| Table | SELECT (RLS policy) | INSERT / UPDATE / DELETE |
|---|---|---|
| profiles | own row, or profiles that share any group with me | UPDATE own row, columns `display_name`, `avatar_url` only (column grant) |
| groups | `is_active_member(id)` | revoked: RPC only |
| group_members | `is_active_member(group_id)` | revoked: RPC only |
| invitations | `is_group_admin(group_id) or created_by = auth.uid()` | revoked: RPC only |
| expenses | `is_active_member(group_id)` | revoked: RPC only |
| expense_splits | `is_active_member(group_id)` | revoked: RPC only |
| settlements | `is_active_member(group_id)` | revoked: RPC only |
| activity_logs | `is_active_member(group_id)` or (`group_id is null and actor_id = auth.uid()`) | revoked: RPC only |

Helper functions (`stable security definer`, `search_path = ''`, using `(select auth.uid())` so Postgres evaluates it once per query):
- `is_active_member(group_id uuid) returns boolean`
- `is_group_admin(group_id uuid) returns boolean`
- `shares_group_with(profile_id uuid) returns boolean`

These helpers are `security definer` so that a policy on `group_members` can query `group_members` without recursion.

**RPC rules.** Each write RPC is `security definer` and must:
1. Reject when `auth.uid()` is null.
2. Lock the relevant group row (`select … for update`) to serialise concurrent writes per group.
3. Check permissions against PRD §5 (active member; admin where required; for **expense and settlement edit or delete, `created_by = auth.uid()` only, with no admin override**; group not archived; involved members still active).
4. Validate inputs (lengths, amounts, currency equals the group's currency, method-specific rules).
5. Write the data and the activity log, then return the minimal result.
6. Raise errors with stable codes (e.g. `SC001 not_a_member`, `SC010 split_sum_mismatch`, `SC020 version_conflict`). These map to friendly messages in TypeScript.

`execute` on RPCs is granted to `authenticated` only. `revoke execute … from public, anon`.

## 5. Balance query
`get_group_balances(p_group_id)` checks `is_active_member`, then returns `(profile_id, net_minor)` for every member (including former members, who have 0):
```
paid      = Σ expenses.amount_minor        where paid_by = p     and not deleted
owed      = Σ expense_splits.share_minor   where profile_id = p  and parent not deleted
sent      = Σ settlements.amount_minor     where from = p        and not deleted
received  = Σ settlements.amount_minor     where to = p          and not deleted
net       = paid − owed + sent − received
```

## 6. Editing and deleting financial records (settlement example)

The same pattern applies to expenses (which also replace their splits).

**`update_settlement(p_id, p_expected_version, p_amount_minor, p_settled_on, p_note, p_payment_method)`**. The signature takes only the editable fields, so the API offers no way to send a new payer, receiver, group or currency. The trigger in §3 is a second guard.
1. `select … for update` the group row, then the settlement row (always in that order, to avoid deadlocks).
2. Reject if the settlement does not exist or is not visible (`SC001`), was not created by the caller (`SC003 not_record_owner`), is deleted (`SC021 record_deleted`), belongs to an archived group, or involves a former member.
3. Reject if `version <> p_expected_version` (`SC020 version_conflict`).
4. Validate the new values. If nothing changed, return success without writing a new version or a log entry.
5. Capture `before`, update the editable columns, set `version = version + 1`, `updated_by = auth.uid()`, `updated_at = now()`, and insert `settlement.updated` with `{ before, after }`. All of this happens in one transaction.

**`delete_settlement(p_id, p_expected_version)`**: same locking and owner checks. Sets `deleted_at`, `deleted_by` and `version + 1`, and logs `settlement.deleted` with a snapshot of the row. If the row is already deleted, it returns success without changes (idempotent).

**Balances need no separate update.** `get_group_balances` always sums current non-deleted rows, so an edit or delete is reflected on the next read. The server action calls `revalidatePath` / `refresh` for the group's pages.

**Audit trail.** Each row holds `created_by/at`, `updated_by/at` and `deleted_by/at` for the latest state. The full history (every previous and new value, who changed it, when) is in `activity_logs`. That table is append-only and written in the same transaction as the change.

> **Salesforce analogy:** this works like Field History Tracking combined with a validation rule that blocks changes to certain fields after creation, except that it is enforced in the database, so no API, UI or future mobile client can bypass it.

## 7. Account deletion flow
1. The server action re-checks the session and confirmation phrase, then calls `delete_my_account_data()` with the user's token. The RPC fails if any balance is non-zero. Otherwise it sets the user's memberships to `left`, revokes their pending invitations, anonymises the profile and logs `account.deleted`.
2. The server then calls `auth.admin.deleteUser(uid)` using the **service-role client in `lib/supabase/admin.ts` (server-only)**, and signs the user out.
3. If step 2 fails, the operation is safe to retry: the profile is already anonymised and step 1 is idempotent.

## 8. Seed and test data
- `supabase/seed.sql` contains **fictional** users (e.g. `alice@example.test`, `bob@example.test`), groups and expenses only.
- pgTAP tests in `supabase/tests/` cover, for each table and RPC: admin / member / former member / non-member / anon access, every PRD §5 permission, idempotent retry, version conflict, the sum-invariant trigger, and cross-group FK rejection.

### Required settlement and expense edit test cases
| Area | Case | Expected |
|---|---|---|
| Authorization | Creator edits or deletes | ✓ |
| | Group admin (not creator) edits or deletes | `SC003`, row unchanged |
| | Payer or receiver who is not the creator edits or deletes | `SC003` |
| | Other active member, former member, non-member, anon | Rejected; non-members see no row at all |
| | Direct `update`/`delete` on the table via the API, as any role | Permission denied (no grant) |
| | Change payer, receiver, group, currency or creator via direct SQL as table owner | Trigger raises an error |
| | Server action called with another user's settlement id | Rejected before the RPC; RPC also rejects |
| Calculation | Edit amount 500 → 300 | Payer's net −200, receiver's net +200; Σ net = 0 |
| | Delete settlement | Both nets return to their pre-settlement values |
| | Edit date, note or payment method only | Balances unchanged |
| | Domain `computeNetBalances` equals `get_group_balances` after a random sequence of create/edit/delete | Equal |
| Concurrency | Two edits with the same `expected_version` | First succeeds, second gets `SC020` |
| | Edit after delete | `SC021` |
| | Delete twice | Second is a no-op success; one `settlement.deleted` log entry |
| | Retry create with the same `client_request_id` | One row |
| Atomicity | Failure injected after update, before log insert | Neither the change nor the log entry persists |
| Audit | Each edit | One `settlement.updated` row with exact before/after values; `updated_by`, `updated_at` and `version` set |
| | Delete | `deleted_by` and `deleted_at` set; row still readable by members; excluded from balances |
