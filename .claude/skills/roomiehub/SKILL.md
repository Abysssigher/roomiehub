---
name: roomiehub
description: RoomieHub team conventions (CS409 final project). Use for ANY work in this repo — adding a feature page, API route, reading or writing Supabase data (chores, shopping_items, expenses, households, dashboard summary, activity feed), a migration or RLS policy, dashboard integration, UI component, or opening a PR. Covers the agreed stack, who owns which files, the complete database guide (database.md: every table, column, RPC, query recipe, error), the API pattern, design tokens, testing (npm run test:db, npm run db:types), and how to tell teammates about changes to shared files.
---

# RoomieHub conventions

Five people build this app in parallel, each with their own Claude agent. Your job is to keep your teammate's work **consistent with everyone else's**. When this skill and a teammate's request conflict, follow the request, but say what convention it breaks.

The source of truth is the team proposal (summarized below) plus these files. Read the ones relevant to your task before writing code:

- **[database.md](database.md) (next to this file): the complete database guide.** Every table and column (what you can write, what's read-only), every RPC, copy-paste query recipes for chores / shopping / dashboard, error messages and what they mean, and how to change the schema. **Read it before any code that touches data.**
- `docs/AUTH_CONTRACT.md`: users, households, `requireHousehold()`, API error format
- `docs/EXPENSES_CONTRACT.md`: money rules, expense API

## 1. Who owns what

| Member | Feature | Branch | Owns |
|---|---|---|---|
| Christine Liou (M1) | Dashboard & shared UI | `feature/dashboard` | `app/(app)/dashboard`, `components/layout`, `components/ui`, design tokens |
| Yuhan Wu (M2) | Auth & household | `feature/auth-household` | `app/auth`, `app/onboarding`, `app/(app)/household`, `lib/auth`, `lib/api`, `lib/supabase`, `components/auth`, `components/household`, auth migration |
| Hsin-Yi Lu (M3) | Chores | `feature/chores` | `features/chores`, `app/(app)/chores`, `app/api/chores` |
| Carleano Chang (M4) | Shopping list | `feature/shopping` | `features/shopping`, `app/(app)/shopping`, `app/api/shopping` |
| Shuyu Cai (M5) | Expenses + **the whole database** | `feature/expenses` | `features/expenses`, `app/(app)/expenses`, `app/api/expenses`, `app/api/settlements`, `supabase/`, `types/database.ts`, `lib/db/` |

**Stay inside your teammate's folders.** Anything in someone else's row, plus `app/(app)/layout.tsx` and `package.json`, is shared → see §7. Any schema need (new column, table, index, RPC) goes to Shuyu, the database owner. Describe what the feature needs; don't write the migration yourself unless she says so.

## 2. Stack (don't add alternatives)

Next.js App Router + TypeScript · Tailwind + shadcn/ui · Supabase Auth + Postgres via `supabase-js` · RLS for authorization · Vercel · **npm only** (never yarn/pnpm).

- No Express, no SQLite, no ORM, no second Supabase client. Import `createClient` from `@/lib/supabase/server` (server) or `@/lib/supabase/client` (browser).
- Never use the service-role/secret key. Never hard-code the project URL or keys; they come from `.env.local` (never committed).
- A new npm package needs a reason. Commit `package.json` **and** `package-lock.json` together.

## 3. Database rules (details: [database.md](database.md))

- **All tables already exist**: `profiles`, `households`, `household_members`, `chores`, `shopping_items`, `expenses`, `expense_shares`, `settlements`, plus `get_dashboard_summary()` and `get_recent_activity()`. **Don't create your own copy** of anything.
- Both Supabase clients are typed (`types/database.ts`): table names, columns, and RPC args autocomplete. Use `Tables<"chores">` etc. instead of hand-written row types.
- Never send `household_id` or `created_by`; never filter by `household_id`. RLS does both.
- Schema changes go in a **new** file in `supabase/migrations/` (`YYYYMMDDHHMMSS_<what>.sql`, idempotent: `if not exists`, `drop policy if exists`, `create or replace`). Never edit a migration that teammates have already run.
- Every table: a `household_id uuid not null default public.current_household_id() references public.households(id) on delete cascade`, RLS on, and select/insert/update/delete policies built on `public.current_household_id()` / `public.is_in_my_household(uid)` (template: AUTH_CONTRACT.md §2).
- Privileges: `revoke all ... from anon, authenticated`, then grant only what's needed (column-level `grant update (col, ...)` for updates). Supabase's defaults include TRUNCATE, which ignores RLS.
- IDs are `uuid`; user ids reference `public.profiles(id)`. Timestamps are `timestamptz`. Money is integer cents.
- **Never disable RLS to "make it work."** Empty `[]` with no error = a policy is missing or doesn't match.
- Multi-row or must-be-consistent writes → a `security definer` RPC with `set search_path = ''` that checks `auth.uid()` and household membership itself and raises an UPPER_SNAKE error code.

After any SQL change: `npm run test:db` (add checks to `supabase/tests/<feature>.test.mjs`: your household can, another household can't, forbidden fields are rejected), then `npm run db:types` and commit `types/database.ts`.

## 4. API & data access

Follow the proposal: **plain CRUD uses `supabase-js` directly; logic that must stay consistent uses an RPC.**

**Chores and shopping (plain CRUD), recommended shape, least code:**
- `app/(app)/<feature>/page.tsx` (server) reads with the server client, inside `<Suspense>`, and passes rows to a `"use client"` view.
- The client view writes with the **browser** client (`@/lib/supabase/client`), then calls `router.refresh()`. RLS + constraints are the validation; show `error.message` mapped per database.md §6.
- No API route needed. Add one under `app/api/<feature>/` only if something outside your page must call it.

**Households, expenses, payments (RPC-backed):** go through the existing Route Handlers (`/api/households/*`, `/api/expenses/*`, `/api/settlements/*`). If you write a Route Handler, use this pattern:

```ts
const auth = await requireHousehold();   // @/lib/auth/guards → 401 / 403 for you
if (!auth.ok) return auth.response;
const { data, error } = await auth.supabase.from("chores").select("*");
if (error) return dbError(error);        // @/lib/api/http → { error: "..." }
```

- Never trust a `household_id`/`user_id` sent from the browser; omit `household_id` and `created_by` on insert.
- Update/delete by id: `.select()` after, and return 404 when it comes back empty.
- Errors are always `{ "error": "Human readable" }` with 400 / 401 / 403 / 404 / 409.
- Put typed read helpers in `features/<feature>/queries.ts` (server-only, wrapped in React `cache`), the way `features/expenses/queries.ts` does. **The dashboard imports these** and must not reimplement your logic (proposal §8). Dashboard numbers come from `getDashboardSummary()` (`lib/db/dashboard.ts`).

## 5. Pages & UI

- **Next 16 with `cacheComponents`:** anything that reads the session or database must render inside `<Suspense fallback={<Skeleton/>}>`, or dev logs "uncached data during prerendering". Pattern: `app/(app)/expenses/page.tsx` (sync page → `<Suspense>` → async data component → client view).

- Pages live in `app/(app)/<feature>/page.tsx` (async Server Component that loads data) with a `"use client"` view in `features/<feature>/`. The `(app)` layout already guarantees a logged-in user with a household and renders the sidebar + header.
- Current user / housemates: `getCurrentUser()` / `getHouseholdMembers()` on the server; `useCurrentUser()` / `useHouseholdMembers()` in client components. Show `"Former member"` for ids not in the member list.
- After a mutation: `router.refresh()`. Show errors with `errorClass` from `@/components/auth/styles`.
- Look: cream background `#f8f9f5`, sage primary `#477451` (hover `#365e40`), soft orange accent `#fff0df` / `#c38a4e`, white `rounded-2xl` cards with `border-[#edf0e9] shadow-sm`, `rounded-xl` inputs and buttons. Reuse `inputClass`, `labelClass`, and the button classes in `components/auth/styles.ts`, and the `components/ui` shadcn components. Every page must work at phone width.
- Clear status labels (pending/completed, needed/purchased), empty states, and a confirm step before destructive actions — the team will run a heuristic evaluation (proposal §11).

## 6. Before you say "done"

```bash
npx tsc --noEmit && npm run lint && npm run test:db && npm run db:types -- --check && npm run build
```

`npm run build` needs the two `NEXT_PUBLIC_SUPABASE_*` variables; placeholders are fine for a compile check. Then try it in the browser with two accounts in two different households (normal + incognito window) and confirm neither can see the other's data. Report honestly what you ran and what you couldn't.

## 7. Git & telling teammates

- Branch from the latest `main` (`git pull` first). Never push to `main`; open a PR, and at least one other member reviews it. Merge small and early — don't wait for everyone.
- Never commit `.env.local`, keys, or passwords.
- **Touching shared or someone else's files** (§1 table, `layout.tsx`, `package.json`, migrations, `lib/`, `types/`): keep the change minimal and add a **"Heads-up for teammates"** section to the PR description listing each shared file, why it changed, and who should review it. Then give your user a short message, ready to paste into the group chat, e.g.:

  > 📣 PR #12 (feature/chores) adds migration `20261120…_chore_repeat.sql` (new `repeat` column on `chores`). Please re-run migrations after it merges. @Shuyu can you review the SQL?

  You can't message teammates yourself — always hand that text to your user.
- Writing for teammates (README, PR text, docs): English, short, concrete.

## 8. Where each feature stands (update this table when it changes)

| Feature | Status | Next step |
|---|---|---|
| Database | **complete and live on Supabase** (`000000`–`040000` all run), tested locally (`npm run test:db`) and end-to-end | Shuyu: keep database.md and `types/database.ts` current |
| Auth & household | built, PR pending | merge `feature/auth-household` first; everything builds on it. `/household` still logs the Suspense warning (layout wraps the whole shell) |
| Expenses | built + tested end-to-end (`features/expenses`) | review & merge `feature/expenses` |
| Chores | **table, RLS, completion tracking ready**; no UI | M3: page + client view per §4, recipes in database.md §5; export `getUpcomingChores()` for the dashboard |
| Shopping list | **page + CRUD implemented**, live multi-account sharing/isolation checks passed (see `features/shopping/VALIDATION.md`); `getNeededItems(limit)` ready | M1: import the helper for the dashboard preview (see `features/shopping/README.md`); M4: PR review |
| Dashboard | mock data | M1: replace mocks with `getDashboardSummary()` + `getRecentActivity()` (database.md §5 Dashboard), then the chores/shopping helpers for the lists |
| Deployment | not started | connect the repo to Vercel, add the env vars, and add the Vercel URL to Supabase Auth redirect URLs |
