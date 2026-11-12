# Database — Overview

One Supabase project, one schema (proposal §4). Owner: Shuyu Cai (M5). Every change goes through a file in `supabase/migrations/`.

**Full guide (every column, RPC, query recipe, error): [`.claude/skills/roomiehub/database.md`](../.claude/skills/roomiehub/database.md).** It's written for Claude agents but reads fine for humans too.

## Migrations (run in this order in the SQL Editor)

| File | Owner | Creates | On Supabase? |
|---|---|---|---|
| `20261112000000_auth_households.sql` | Yuhan (M2) | `profiles`, `households`, `household_members`, RLS helpers, household RPCs | ✅ |
| `20261112010000_expenses.sql` | Shuyu (M5) | `expenses`, `expense_shares`, `settlements`, expense RPCs, `get_household_balances()` | ✅ |
| `20261112020000_chores_shopping.sql` | Shuyu (M5): schema only | `chores`, `shopping_items` (proposal §4.1 columns + `created_by`) | ✅ |
| `20261112030000_harden_auth_privileges.sql` | Shuyu (M5), review: Yuhan | Resets grants on the auth tables (removes TRUNCATE etc.) | ✅ |
| `20261112040000_dashboard_activity.sql` | Shuyu (M5) | `completed_at/by`, `purchased_at/by`, unassign-on-leave trigger, `get_dashboard_summary()`, `get_recent_activity()` | ✅ |

Every file is safe to re-run. **Never edit a migration that teammates have already run** — add a new file named `YYYYMMDDHHMMSS_<what>.sql`.

## Tables at a glance

| Table | Write how | Who can write |
|---|---|---|
| `profiles` | `PATCH /api/profile` (`display_name` only) | yourself |
| `households` / `household_members` | household RPCs | see AUTH_CONTRACT.md |
| `chores` | supabase-js insert/update/delete | anyone in the household; `assigned_to` must be a housemate |
| `shopping_items` | supabase-js insert/update/delete | anyone in the household |
| `expenses` / `expense_shares` | `create_expense` / `update_expense` RPCs; delete directly | creator or payer |
| `settlements` | `record_settlement` RPC; delete directly | either person in the payment |

Updatable columns: `chores (title, assigned_to, due_date, status)`, `shopping_items (name, quantity, category, purchased)`. `household_id`, `created_by`, `completed_*`, and `purchased_*` are filled in by the database; never send them.

## TypeScript types: `npm run db:types`

`types/database.ts` is generated from the migrations (same PGlite setup as the tests) and both Supabase clients use it, so `.from("chores")` and `.rpc(...)` are fully typed. Re-run after any migration change and commit the result; `npm run db:types -- --check` fails if it's stale.

## Testing RLS locally — `npm run test:db`

Runs every migration (twice) in PGlite, an in-memory Postgres, with Supabase's `auth` faked, then runs `supabase/tests/*.test.mjs`. No Docker or Supabase login needed.

```bash
npm run test:db            # all
npm run test:db chores     # only files whose name contains "chores"
```

Changed or added a table? Add checks to a `supabase/tests/<feature>.test.mjs` (copy `chores_shopping.test.mjs`): your own household can read and write, another household can't, and fields you can't set are rejected.
