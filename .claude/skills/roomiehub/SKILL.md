---
name: roomiehub
description: RoomieHub team conventions (CS409 final project). Use for ANY work in this repo — adding a feature page, API route, Supabase table/migration/RLS policy, dashboard integration, UI component, or opening a PR. Covers the agreed stack, folder layout, who owns which files, the database/RLS rules, the API pattern, design tokens, testing (npm run test:db), and how to tell teammates about changes to shared files.
---

# RoomieHub conventions

Five people build this app in parallel, each with their own Claude agent. Your job is to keep your teammate's work **consistent with everyone else's**. When this skill and a teammate's request conflict, follow the request, but say what convention it breaks.

The source of truth is the team proposal (summarized below) plus these docs in the repo — read the ones relevant to your task before writing code:

- `docs/AUTH_CONTRACT.md` — users, households, `requireHousehold()`, RLS template, API error format
- `docs/DATABASE.md` — every table, migration order, what's writable, `npm run test:db`
- `docs/EXPENSES_CONTRACT.md` — money rules and the functions the dashboard should call

## 1. Who owns what

| Member | Feature | Branch | Owns |
|---|---|---|---|
| Christine Liou (M1) | Dashboard & shared UI | `feature/dashboard` | `app/(app)/dashboard`, `components/layout`, `components/ui`, design tokens |
| Yuhan Wu (M2) | Auth & household | `feature/auth-household` | `app/auth`, `app/onboarding`, `app/(app)/household`, `lib/auth`, `lib/api`, `lib/supabase`, `components/auth`, `components/household`, auth migration |
| Hsin-Yi Lu (M3) | Chores | `feature/chores` | `features/chores`, `app/(app)/chores`, `app/api/chores` |
| Carleano Chang (M4) | Shopping list | `feature/shopping` | `features/shopping`, `app/(app)/shopping`, `app/api/shopping` |
| Shuyu Cai (M5) | Expenses + DB schema | `feature/expenses` | `features/expenses`, `app/(app)/expenses`, `app/api/expenses`, `app/api/settlements`, `supabase/` |

**Stay inside your teammate's folders.** Anything in someone else's row, plus `app/(app)/layout.tsx`, `package.json`, and `supabase/migrations/`, is shared → see §7.

## 2. Stack (don't add alternatives)

Next.js App Router + TypeScript · Tailwind + shadcn/ui · Supabase Auth + Postgres via `supabase-js` · RLS for authorization · Vercel · **npm only** (never yarn/pnpm).

- No Express, no SQLite, no ORM, no second Supabase client. Import `createClient` from `@/lib/supabase/server` (server) or `@/lib/supabase/client` (browser).
- Never use the service-role/secret key. Never hard-code the project URL or keys; they come from `.env.local` (never committed).
- A new npm package needs a reason. Commit `package.json` **and** `package-lock.json` together.

## 3. Database rules

- The tables already exist — see `docs/DATABASE.md`. **Don't create your own copy** of `chores` / `shopping_items`.
- Schema changes go in a **new** file in `supabase/migrations/` (`YYYYMMDDHHMMSS_<what>.sql`, idempotent: `if not exists`, `drop policy if exists`, `create or replace`). Never edit a migration that teammates have already run.
- Every table: a `household_id uuid not null default public.current_household_id() references public.households(id) on delete cascade`, RLS on, and select/insert/update/delete policies built on `public.current_household_id()` / `public.is_in_my_household(uid)` (template: AUTH_CONTRACT.md §2).
- Privileges: `revoke all ... from anon, authenticated`, then grant only what's needed (column-level `grant update (col, ...)` for updates). Supabase's defaults include TRUNCATE, which ignores RLS.
- IDs are `uuid`; user ids reference `public.profiles(id)`. Timestamps are `timestamptz`. Money is integer cents.
- **Never disable RLS to "make it work."** Empty `[]` with no error = a policy is missing or doesn't match.
- Multi-row or must-be-consistent writes → a `security definer` RPC with `set search_path = ''` that checks `auth.uid()` and household membership itself and raises an UPPER_SNAKE error code.

After any SQL change: `npm run test:db`, and add checks to `supabase/tests/<feature>.test.mjs` (your household can, another household can't, forbidden fields are rejected).

## 4. API & data access

Plain CRUD → `supabase-js` (RLS does the checking). Validation or multi-step logic → RPC. The team's existing code exposes both through **Route Handlers** under `app/api/<feature>/`; follow that pattern:

```ts
const auth = await requireHousehold();   // @/lib/auth/guards → 401 / 403 for you
if (!auth.ok) return auth.response;
const { data, error } = await auth.supabase.from("chores").select("*");
if (error) return dbError(error);        // @/lib/api/http → { error: "..." }
```

- Never trust a `household_id`/`user_id` sent from the browser; omit `household_id` and `created_by` on insert.
- Update/delete by id: `.select()` after, and return 404 when it comes back empty.
- Errors are always `{ "error": "Human readable" }` with 400 / 401 / 403 / 404 / 409.
- Put typed read helpers in `features/<feature>/queries.ts` (server-only, wrapped in React `cache`), the way `features/expenses/queries.ts` does. **The dashboard imports these** — it must not reimplement your logic (proposal §8).

## 5. Pages & UI

- Pages live in `app/(app)/<feature>/page.tsx` (async Server Component that loads data) with a `"use client"` view in `features/<feature>/`. The `(app)` layout already guarantees a logged-in user with a household and renders the sidebar + header.
- Current user / housemates: `getCurrentUser()` / `getHouseholdMembers()` on the server; `useCurrentUser()` / `useHouseholdMembers()` in client components. Show `"Former member"` for ids not in the member list.
- After a mutation: `router.refresh()`. Show errors with `errorClass` from `@/components/auth/styles`.
- Look: cream background `#f8f9f5`, sage primary `#477451` (hover `#365e40`), soft orange accent `#fff0df` / `#c38a4e`, white `rounded-2xl` cards with `border-[#edf0e9] shadow-sm`, `rounded-xl` inputs and buttons. Reuse `inputClass`, `labelClass`, and the button classes in `components/auth/styles.ts`, and the `components/ui` shadcn components. Every page must work at phone width.
- Clear status labels (pending/completed, needed/purchased), empty states, and a confirm step before destructive actions — the team will run a heuristic evaluation (proposal §11).

## 6. Before you say "done"

```bash
npx tsc --noEmit && npm run lint && npm run test:db && npm run build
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
| Auth & household | built, PR pending | merge `feature/auth-household` first — others build on it |
| Expenses | built + tested (`features/expenses`) | review & merge `feature/expenses` |
| Chores | **table + RLS ready**, no UI | M3: `features/chores/{types,queries}.ts`, `app/api/chores`, `app/(app)/chores/page.tsx`; export `getPendingChores()` for the dashboard |
| Shopping list | **table + RLS ready**, no UI | M4: same shape under `shopping`; export `getShoppingSummary()` for the dashboard |
| Dashboard | mock data | M1: swap mocks for `getMyBalanceCents()`, `getMonthlySpendingCents()`, `getHouseholdMembers()`, plus the chores/shopping helpers once they exist |
| Deployment | not started | connect the repo to Vercel, add the env vars, and add the Vercel URL to Supabase Auth redirect URLs |
