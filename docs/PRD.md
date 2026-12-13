# SplitCircle — Product Requirements (MVP)

Status: Draft for review · Phase 0 · Last updated 2026-12-13

## 1. Problem and goal

Friends, roommates, couples and travel groups share costs and lose track of who owes whom. SplitCircle lets a small group record shared expenses, see exact balances, and record repayments made outside the app.

The first release is a **free, invitation-based personal beta** (tens of users, not thousands). Correctness and privacy come before features.

## 2. Users and core scenarios

| Persona | Scenario |
|---|---|
| Roommates | Monthly rent, utilities, groceries; one person pays, everyone splits equally. |
| Travel group | Hotel paid by one person, split by percentage; dinner split by exact amounts. |
| Couple | Ongoing shared costs, periodic "settle up". |

## 3. Scope

### In scope (MVP)
1. Registration, login, logout, password reset and profile (display name, optional avatar).
2. Group creation; secure invitation links.
3. Group membership with two roles: **admin** and **member**.
4. Add, edit and delete expenses (single payer per expense).
5. Split methods: **equal**, **exact amounts**, **percentage**.
6. Per-group balances and settle-up suggestions.
7. Record, edit and delete repayments (settlements). No real money moves.
8. Group activity history.
9. Mobile-first dashboard: total owed/owing per group, recent activity.
10. Account deletion and personal data export (JSON).

### Out of scope (MVP)
Real payments, multiple payers per expense, shares/ratio splits, itemised receipts, receipt photos, recurring expenses, multi-currency within a group, currency conversion, push/email notifications, comments, non-registered placeholder members, native apps (planned later with Expo), offline writes.

## 4. Business rules

- **One currency per group**, chosen at creation and immutable. Totals in different currencies are never added together; the dashboard shows one figure per currency.
- Money is stored as **integer minor units** (e.g. paise, cents). See ARCHITECTURE.md §6.
- An expense has exactly one payer, who must be an active member. The payer does not have to be a participant.
- Every expense's split shares sum **exactly** to its total.
- Balances are always **derived** from expenses and settlements. They are never stored or typed in by hand.
- Deleting an expense or settlement is a **soft delete**: it drops out of balances but stays in history.
- A member can leave, or be removed, only when their group balance is exactly zero.
- Once a member has left, expenses and settlements that involve them become read-only, so their balance stays zero. An admin can re-add them to unlock those records.
- Only the member who **created** an expense can edit or delete it. Being payer or admin gives no extra rights. If that creator leaves the group or deletes their account, the expense becomes permanently read-only; mistakes are then corrected with a new expense or a settlement.
- The same creator-only rule applies to **settlements**. A settlement's creator can edit only its **amount, date, note and payment method**. Payer, receiver, group, currency and creator never change after creation; to fix one of those, delete the settlement and record a new one.
- Payment method is optional and informational only (`cash`, `bank_transfer`, `upi`, `card`, `other`). It records how people repaid each other outside the app.
- A group always has at least one admin.
- Groups can be archived (made read-only) by an admin. Groups are never hard-deleted in the MVP.

## 5. Roles and permissions

"Active member" means a user whose membership status in the group is `active`.

| Action | Non-member | Active member | Admin |
|---|---|---|---|
| View group, members, expenses, balances, activity | ✗ | ✓ | ✓ |
| Create invitation link | ✗ | ✓ | ✓ |
| Revoke invitation | ✗ | Own only | ✓ |
| Accept invitation (with valid token) | ✓ (signed in) | n/a | n/a |
| Add expense | ✗ | ✓ | ✓ |
| Edit / delete expense | ✗ | Only if they created it | Only if they created it |
| Record settlement | ✗ | If they are payer or receiver | ✓ (any members) |
| Edit / delete settlement | ✗ | Only if they created it | Only if they created it |
| Rename group | ✗ | ✗ | ✓ |
| Promote / demote admin | ✗ | ✗ | ✓ (not the last admin) |
| Remove member (zero balance) | ✗ | ✗ | ✓ |
| Leave group (zero balance) | n/a | ✓ | ✓ (not the last admin) |
| Archive group | ✗ | ✗ | ✓ |

Former members lose access to the group's data. Their past records stay in place, attributed by name.

## 6. Acceptance criteria

The format is "Given / When / Then". Each criterion maps to unit, database (RLS) or E2E tests.

### F1 Registration, login, profiles
- A visitor can sign up with email and password. The account works only after email confirmation.
- Wrong credentials show a generic error that does not reveal whether the email exists.
- A signed-in user can edit their display name (1–50 characters). Other users cannot edit it.
- Signed-out users who open any `/app` route are redirected to login, and nothing private is rendered.
- Password reset works by emailed link.

### F2 Groups and invitations
- A user creates a group with a name (1–100 characters) and a currency from the supported list, and becomes its admin.
- An active member can generate an invitation link. The link contains a random token of at least 128 bits. Only the token's hash is stored.
- An invitation expires after 7 days, works once, and can be revoked. Expired, revoked or used links show a neutral "invitation not valid" page.
- Opening a valid link while signed out sends the user to login or signup, then back to the invitation.
- Accepting an invitation for a group the user already belongs to changes nothing (idempotent).

### F3 Membership and permissions
- Every action in §5 succeeds for allowed roles and fails for others. This is checked by database tests using separate accounts, not only by hidden UI.
- A user who is not a member gets no rows from any group table, even when calling the database API directly with their own token.
- The last admin cannot leave or be demoted.
- A member with a non-zero balance cannot leave or be removed. The UI shows the outstanding amount.

### F4 Expenses
- An active member can add an expense with description (1–200 characters), amount, date, payer, participants and split method.
- Amount input is parsed as text into minor units. `0`, negative amounts, too many decimals for the currency, and amounts above the maximum are rejected.
- Retrying the same create request, for example after a double-tap or network retry, creates exactly one expense.
- Editing replaces the splits atomically: other users never see a half-updated expense. An edit made against an outdated version is rejected with a "refresh and retry" message.
- Deleting removes the expense from balances, keeps it in history, and logs who deleted it and when.
- Only the expense's creator sees the edit and delete actions. Any other user, including the payer and group admins, is rejected by the database when attempting either action.

### F5 Split methods
- **Equal:** shares differ by at most one minor unit and sum to the total. Leftover units are assigned deterministically (ARCHITECTURE.md §6.3).
- **Exact:** the entered amounts must add up to the total exactly. Otherwise the form shows the difference and cannot be submitted.
- **Percentage:** percentages have up to 2 decimal places and must add up to exactly 100.00%. Computed shares sum to the total, using deterministic largest-remainder rounding.
- Identical inputs always produce identical shares, on the server, the client and the future mobile app.

### F6 Balances and settlement suggestions
- Each member's net balance equals what they paid, minus their shares, plus settlements they paid, minus settlements they received. The group's net balances always sum to zero.
- Suggestions settle every non-zero balance with at most (n − 1) transfers, and are deterministic for the same balances.
- When every balance is zero, the group shows "All settled up".

### F7 Settlements
- Recording a settlement (payer → receiver, amount, date, optional note) updates both balances immediately.
- Retries do not create duplicates. Payer and receiver must differ and both must be active members.
- The UI states clearly that no money is transferred by SplitCircle.
- The creator can edit amount, date, note and payment method. Balances reflect the edit immediately, because they are always recalculated from current rows.
- Any attempt to change payer, receiver, group, currency or creator is rejected by the database, even when the API is called directly.
- An edit made against an outdated version is rejected with a "refresh and retry" message. Editing a deleted settlement is rejected.
- Deleting is a soft delete. The settlement drops out of balances, stays visible in history as deleted, and records `deleted_by` / `deleted_at`. Deleting an already-deleted settlement changes nothing.
- The payer, the receiver, other members and admins who did not create the settlement are all rejected when they try to edit or delete it, by both the server and the database.
- Every edit and delete writes an activity entry with the before and after values, in the same transaction as the change.

### F8 Activity history
- Creating, editing or deleting an expense or settlement, and every membership or invitation change, writes an activity entry in the same transaction as the change.
- Activity entries cannot be edited or deleted through the API. An expense's activity shows its values before and after each edit.

### F9 Dashboard
- On a 360 px wide screen, the dashboard shows the user's groups, their net position per group, and their overall position per currency, without horizontal scrolling.
- Amounts are formatted with the group's currency. Amounts in different currencies are never added together.
- Empty states guide a new user to create or join a group.

### F10 Account deletion and export
- A user can download a JSON export containing their profile, memberships, and the expenses, splits, settlements and activity of groups they belong to.
- Account deletion requires re-typing a confirmation phrase. It is blocked while the user has a non-zero balance in any group.
- After deletion, the user's sign-in no longer works, and their profile shows as "Deleted user". Shared financial records stay intact for the other members.

## 7. Non-functional requirements

- **Mobile-first:** designed at 360 px first; touch targets of at least 44 px; meets WCAG 2.2 AA.
- **Performance:** dashboard is interactive in under 2.5 s on a mid-range phone over 4G.
- **Privacy:** no third-party analytics or trackers in the beta. Private financial data is never cached by a service worker.
- **Data integrity:** financial writes are atomic and idempotent, enforced in the database.
- **Cost:** free tiers only. Any paid service needs explicit owner approval.

## 8. Confirmed decisions (2026-12-13)
| Topic | Decision |
|---|---|
| Expense edit/delete | Creator only (not payer, not admin) |
| Account deletion | Blocked while any group balance is non-zero; profile is anonymised and shared records are kept |
| Signup | Open signup with email confirmation; groups can be joined only by invitation |
| Currencies | INR, USD, EUR, GBP, AUD, CAD, SGD, AED, MYR, JPY |
| Invitations | Shareable links only; no email sending in the MVP |
| Settlement edit/delete | Creator only (not admins). Editable: amount, date, note, payment method. Immutable: payer, receiver, group, currency, creator. Soft delete with audit trail |
| CI (GitHub Actions) | Implemented in Phase 1, not Phase 0. Strategy in ARCHITECTURE.md §8 |
| Branching | `feature/*` → pull request → `main`. No `develop` branch |
| Repository | Public on GitHub (enables free required status checks); owner commits manually |
