# RoomieHub database — complete guide

Owner: **Shuyu Cai (M5)**. This is the reference for every table, function, and rule. If something you need isn't here, ask your user to check with Shuyu before inventing a table or column.

Contents: 1 mental model · 2 clients & types · 3 tables · 4 functions (RPCs) · 5 recipes per feature · 6 errors · 7 gotchas · 8 changing the schema

---

## 1. Mental model (read this first)

- **Everything belongs to a household.** Every row has `household_id`. A user is in at most one household.
- **RLS does the authorization.** Queries return only the caller's household's rows automatically. You never filter by `household_id` yourself and you **never send `household_id` or `created_by`**; the database fills them in from the session.
- **Empty `[]` with no error** means "RLS hid it", not "the query is wrong". Usually: not logged in, not in a household, or the row belongs to another household.
- **Two ways to write:**
  - *Plain CRUD* (chores, shopping items): `supabase.from(...).insert/update/delete` directly; RLS + constraints validate.
  - *Business logic* (households, expenses, payments): call an **RPC** (`supabase.rpc(...)`). Those tables reject direct writes.
- **Users** are `profiles.id` (= Supabase auth user id). Show names from the household member list; ids that aren't in it are **"Former member"**.
- **Money** is integer cents. **Dates** (`due_date`) are `"YYYY-MM-DD"` strings. **Timestamps** are ISO strings in UTC.

## 2. Clients & types

```ts
// Server Components, Route Handlers, Server Actions
import { createClient } from "@/lib/supabase/server";
const supabase = await createClient();

// "use client" components
import { createClient } from "@/lib/supabase/client";
const supabase = createClient();

// In API routes, prefer the guard: it gives you a logged-in, in-a-household client
const auth = await requireHousehold();            // @/lib/auth/guards
if (!auth.ok) return auth.response;
auth.supabase.from("chores")...                   // typed
auth.user.id / auth.user.householdId
```

Both clients are typed with `Database` from `types/database.ts` (generated: `npm run db:types`), so table names, columns, insert/update shapes, and RPC args autocomplete and type-check.

```ts
import type { Tables, TablesInsert, TablesUpdate } from "@/types/database";
type Chore = Tables<"chores">;                    // a row
type NewChore = TablesInsert<"chores">;           // what insert accepts
type ChorePatch = TablesUpdate<"chores">;         // what update accepts
```

Current user and housemates (see AUTH_CONTRACT.md):
`getCurrentUser()` / `getHouseholdMembers()` on the server; `useCurrentUser()` / `useHouseholdMembers()` in client components under `app/(app)/`.

## 3. Tables

✏️ = you may send it on insert/update · 🔒 = set by the database, read-only for you

### `profiles` (M2)
| column | type | |
|---|---|---|
| `id` | uuid | 🔒 = auth user id |
| `email` | text | 🔒 |
| `display_name` | text 1–50 | ✏️ only via `PATCH /api/profile` |
| `created_at` | timestamptz | 🔒 |

Visible: yourself + current housemates. Created automatically at sign-up.

### `households` / `household_members` (M2)
`households`: `id`, `name` (1–60, owner can rename via `PATCH /api/households/me`), `invite_code` (8 chars), `created_by`, `created_at`.
`household_members`: `household_id`, `user_id` (unique → one household per user), `role` (`"owner" | "member"`), `joined_at`.
All writes go through `/api/households/*` (see AUTH_CONTRACT.md §5). When the last member leaves, the household **and all its data** are deleted.

### `chores` (feature: M3)
| column | type | |
|---|---|---|
| `id` | uuid | 🔒 |
| `household_id` | uuid | 🔒 default = your household |
| `title` | text, 1–100 chars after trim | ✏️ required |
| `assigned_to` | uuid \| null | ✏️ must be a **current** housemate or null |
| `due_date` | `"YYYY-MM-DD"` \| null | ✏️ |
| `status` | `"pending" \| "completed"` | ✏️ default `"pending"` |
| `created_by` | uuid | 🔒 = you |
| `created_at` | timestamptz | 🔒 |
| `completed_at` | timestamptz \| null | 🔒 set when status → completed, cleared when → pending |
| `completed_by` | uuid \| null | 🔒 who completed it |

Anyone in the household can create, edit, complete, and delete any chore. When someone leaves, their **pending** chores become unassigned (completed ones keep them as history).

### `shopping_items` (feature: M4)
| column | type | |
|---|---|---|
| `id` | uuid | 🔒 |
| `household_id` | uuid | 🔒 |
| `name` | text, 1–100 chars after trim | ✏️ required |
| `quantity` | integer 1–999 | ✏️ default 1 |
| `category` | text 1–40 \| null | ✏️ free text; the UI picks the list (e.g. Groceries, Household, Personal care, Other) |
| `purchased` | boolean | ✏️ default false |
| `created_by` | uuid | 🔒 |
| `created_at` | timestamptz | 🔒 |
| `purchased_at` / `purchased_by` | timestamptz / uuid \| null | 🔒 set when purchased → true, cleared when → false |

Anyone in the household can add, edit, tick off, and delete items.

### `expenses`, `expense_shares`, `settlements` (M5)
Read freely. Write **only** through the RPCs in §4 or the `/api/expenses` and `/api/settlements` routes (docs/EXPENSES_CONTRACT.md). Delete: an expense by its creator or payer; a settlement by either person in it.
- `expenses`: `id, household_id, description, amount_cents, paid_by, created_by, created_at`
- `expense_shares`: `expense_id, user_id, household_id, share_cents, disputed_at`
- `settlements`: `id, household_id, from_user, to_user, amount_cents, created_by, created_at`

## 4. Functions (RPCs)

Call with `supabase.rpc("name", { args })`. They raise UPPER_SNAKE codes in `error.message`.

| Function | Args | Returns | Errors |
|---|---|---|---|
| `get_dashboard_summary` | `p_tz?` (default `America/Chicago`) | JSON, see `DashboardSummary` in `lib/db/dashboard.ts` | NOT_IN_HOUSEHOLD |
| `get_recent_activity` | `p_limit?` (default 10, max 50) | rows: `kind, actor_id, subject, amount_cents, other_user_id, item_id, occurred_at` | — |
| `get_household_balances` | — | rows: `user_id, paid_cents, owed_cents, sent_cents, received_cents, net_cents` | — |
| `create_expense` | `p_description, p_amount_cents, p_paid_by, p_participant_ids` | expense row | INVALID_* |
| `update_expense` | `p_expense_id` + same as create | expense row | EXPENSE_NOT_FOUND, NOT_ALLOWED, EXPENSE_LOCKED |
| `set_share_dispute` | `p_expense_id, p_disputed` | void | EXPENSE_NOT_FOUND |
| `record_settlement` | `p_from_user, p_to_user, p_amount_cents` | settlement row | INVALID_SETTLEMENT, INVALID_AMOUNT |
| `create_household` / `join_household` / `leave_household` / `regenerate_invite_code` / `remove_household_member` | see AUTH_CONTRACT.md | | |
| `current_household_id()` / `is_in_my_household(uid)` | for RLS policies in SQL | | |

Server-side wrappers you should use instead of calling these yourself:
- `getDashboardSummary()`, `getRecentActivity(limit)` → `lib/db/dashboard.ts`
- `getExpenses()`, `getSettlements()`, `getBalances()` → `features/expenses/queries.ts`

## 5. Recipes

All snippets type-check against `types/database.ts`. Server code shown; in client components use the browser client the same way.

### Chores (M3)

```ts
// List: pending first, then by due date (nulls last), newest first
const { data: chores, error } = await supabase
  .from("chores")
  .select("*")
  .order("status", { ascending: false })          // "pending" > "completed"
  .order("due_date", { ascending: true, nullsFirst: false })
  .order("created_at", { ascending: false });

// Only mine / overdue
const today = summary.today;                      // from getDashboardSummary(), "YYYY-MM-DD" in Chicago
await supabase.from("chores").select("*").eq("assigned_to", userId).eq("status", "pending");
await supabase.from("chores").select("*").eq("status", "pending").lt("due_date", today);

// Create — no household_id / created_by
const { data: chore, error } = await supabase
  .from("chores")
  .insert({ title: title.trim(), assigned_to: assigneeId ?? null, due_date: dueDate || null })
  .select()
  .single();

// Complete / re-open (completed_at + completed_by are filled in for you)
await supabase.from("chores").update({ status: "completed" }).eq("id", id).select();

// Edit
await supabase.from("chores").update({ title, assigned_to, due_date }).eq("id", id).select();

// Delete
const { data } = await supabase.from("chores").delete().eq("id", id).select("id");
if (!data?.length) { /* not found or another household's → 404 */ }
```

Show the assignee: `members.find((m) => m.id === chore.assigned_to)?.displayName ?? (chore.assigned_to ? "Former member" : "Unassigned")`.

Give the dashboard a helper in `features/chores/queries.ts`, e.g. `getUpcomingChores(limit)` (pending, ordered by due date).

### Shopping list (M4)

```ts
// List: still-needed first, grouped by category in the UI
const { data: items } = await supabase
  .from("shopping_items")
  .select("*")
  .order("purchased", { ascending: true })
  .order("category", { ascending: true, nullsFirst: false })
  .order("created_at", { ascending: false });

// Add
await supabase.from("shopping_items")
  .insert({ name: name.trim(), quantity: qty, category: category || null })
  .select().single();

// Tick off / untick (purchased_at + purchased_by are filled in for you)
await supabase.from("shopping_items").update({ purchased: true }).eq("id", id).select();

// "Clear purchased" button
await supabase.from("shopping_items").delete().eq("purchased", true).select("id");
```

Give the dashboard a helper in `features/shopping/queries.ts`, e.g. `getNeededItems(limit)`.

### Dashboard (M1)

```tsx
import { getDashboardSummary, getRecentActivity } from "@/lib/db/dashboard";
import { formatCents } from "@/features/expenses/money";

const [summary, activity] = await Promise.all([getDashboardSummary(), getRecentActivity(8)]);

summary.chores.pending          // "Pending Chores" card
summary.chores.dueThisWeek      // "2 due this week"
summary.shopping.needed         // "3 still needed"
summary.expenses.myNetCents     // "My Balance": > 0 "You're owed", < 0 "You owe"
summary.memberCount             // "Housemates"
summary.expenses.thisMonthCents // vs lastMonthCents for the trend arrow
```

Turn activity rows into sentences with the member list (`nameOf(id)` → "You" / display name / "Former member"):

| kind | sentence |
|---|---|
| `member_joined` | "{actor} joined the household" |
| `chore_added` | "{actor} added the chore {subject}" (+ " for {other}" if set) |
| `chore_completed` | "{actor} completed {subject}" |
| `item_added` / `item_purchased` | "{actor} added / bought {subject}" |
| `expense_added` | "{actor} added {subject} ({amount}), paid by {other}" |
| `payment_recorded` | "{actor} paid {other} {amount}" |

Read-only data is enough for the dashboard; links go to `/chores`, `/shopping`, `/expenses`. All of this reads the session, so put it inside `<Suspense>` (see SKILL.md §5).

## 6. Errors you will see

| Message contains | Meaning | Return |
|---|---|---|
| `violates row-level security policy` | Insert/update rejected by RLS: `assigned_to` isn't a current housemate, or no household | 400 "…must be someone in your household" |
| `violates check constraint "<table>_<col>_check"` | Value out of range (blank title, quantity 0, bad status) | 400 |
| `violates foreign key constraint` | Referenced user/row doesn't exist | 400 |
| `permission denied for table` | You wrote a column/table you can't (🔒 column, or a table that's RPC-only) | fix the code |
| `NOT_IN_HOUSEHOLD`, `INVALID_*`, … | RPC codes | `dbError()` / `expenseDbError()` map them |
| update/delete returns `[]` | Row not found **or** belongs to another household | 404 |

In route handlers, `dbError(error)` from `@/lib/api/http` turns any of these into `{ error }` JSON.

## 7. Gotchas

- **`due_date` is a plain date.** Don't `new Date("2026-11-20")` it; that's UTC midnight and shows the previous day in Chicago. Format with `new Date(due + "T00:00:00")` or compare strings (`due < today`).
- **"Today" lives in Chicago** (`APP_TIME_ZONE`). Take it from `summary.today`; don't use the server clock (UTC on Vercel).
- **Never `.single()` on a list.** It errors when there are 0 or 2+ rows. Use `.maybeSingle()` for "zero or one".
- **Always `.select()` after `update`/`delete`** if you need to know whether anything changed.
- **bigint columns** (balances) arrive as strings in some code paths; wrap them in `Number()`.
- **Former members**: ids in old rows may not be in `members`. Never crash on that.
- **Realtime is not enabled.** After a mutation call `router.refresh()`. Ask Shuyu if you need live updates.
- **No service-role key, ever.** If something "only works" with it, the RLS policy or your query is wrong.
- **Don't disable RLS** or add a permissive policy to debug. Run `npm run test:db` and read §6 instead.

## 8. Changing the schema

1. Talk to Shuyu first (the proposal: no unannounced shared-schema changes).
2. Add a **new** file `supabase/migrations/YYYYMMDDHHMMSS_<what>.sql`. Never edit one that's been run on the project (see the table in `docs/DATABASE.md` for which have). Make it re-runnable (`if not exists`, `drop policy if exists`, `create or replace`).
3. New table → copy the shape of `20261112020000_chores_shopping.sql`: `household_id` default, RLS on, 4 policies, `revoke all` + exact grants (column-level for update).
4. `npm run test:db`: add checks in `supabase/tests/<feature>.test.mjs` (own household can, other household can't, forbidden fields rejected).
5. `npm run db:types` and commit `types/database.ts` with the migration.
6. In the PR, add the "Heads-up for teammates" section and hand your user a group-chat message. **Someone runs the migration in the Supabase SQL Editor after merge**; say so in the PR.
