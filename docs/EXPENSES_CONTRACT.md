# Expenses — Guide for Teammates

Owner: Shuyu Cai. Builds on [AUTH_CONTRACT.md](./AUTH_CONTRACT.md).

## Setup

Run the migrations in order — see [DATABASE.md](./DATABASE.md). Test locally with `npm run test:db`.

## Rules

- Money is **integer cents** (USD). Format with `formatCents()` from `features/expenses/money.ts`.
- Equal split only. The database computes shares; leftover cents go one each to participants in ascending `user_id` order, so shares always add up to the amount.
- `netCents > 0` → the household owes that person; `< 0` → they owe.
- Creating and editing expenses, and recording payments, only go through RPCs (clients can't insert or update these tables directly).
- Anyone in a split can **dispute** their share. It's a visible flag only (balances don't change), so it can't be used to dodge a debt. The payer resolves it by editing (which re-splits and clears flags) or deleting.

## For the Dashboard (Member 1)

Don't recompute balances. Use the dashboard summary (one call for every card):

```tsx
import { getDashboardSummary } from "@/lib/db/dashboard";
import { formatCents } from "@/features/expenses/money";

const { expenses } = await getDashboardSummary();
expenses.myNetCents      // e.g. -2500 → "You owe $25.00"
expenses.thisMonthCents  // vs expenses.lastMonthCents (Chicago calendar months)
```

For a list of recent expenses: `(await getExpenses()).slice(0, 3)` from `@/features/expenses/queries`.

## Endpoints

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/expenses` | — | `Expense[]` (newest 100, with `shares`) |
| POST | `/api/expenses` | `{ description, amountCents, paidBy, participantIds }` | `201 Expense` |
| PATCH | `/api/expenses/:id` | same as POST | `Expense` (creator or payer only; `409` if it involves a former member) |
| DELETE | `/api/expenses/:id` | — | `204` (creator or payer only, else `404`) |
| PUT | `/api/expenses/:id/dispute` | `{ disputed: boolean }` | `204` (your own share only) |
| GET | `/api/expenses/balances` | — | `{ balances: MemberBalance[], suggestions: SuggestedTransfer[] }` |
| GET | `/api/settlements` | — | `Settlement[]` |
| POST | `/api/settlements` | `{ fromUser, toUser, amountCents }` (you must be one of them) | `201 Settlement` |
| DELETE | `/api/settlements/:id` | — | `204` (either person in the payment, else `404`) |

Types live in `features/expenses/types.ts`.

## Known limits (MVP)

- You can't add someone who has left to a new expense, and expenses involving them can't be edited (only deleted). Their balance still shows as "Former member", and you can still record payments with them.
- Payments are trust-based: either person can record one, and either can undo it.
- An account that appears in any expense can't be deleted from Supabase Auth (FKs keep the ledger intact).
