# Auth & Household — Guide for Teammates

Owner: Yuhan Wu. Read this before writing any table, API route, or page for Chores, Shopping, or Expenses.

**TL;DR**

1. Every table gets a `household_id` column and the 4 RLS policies in [§2](#2-your-tables-copy-this-template).
2. In API routes, start with `requireHousehold()` ([§3](#3-api-routes)).
3. In client components under `app/(app)/`, use `useCurrentUser()` / `useHouseholdMembers()` ([§4](#4-pages--components)).

---

## 1. What already exists

| Table | Columns you'll use | Notes |
|---|---|---|
| `profiles` | `id` (uuid, = auth user id), `display_name`, `email` | Created automatically on sign-up |
| `households` | `id` (uuid), `name`, `invite_code` | |
| `household_members` | `household_id`, `user_id`, `role` (`owner`/`member`) | One household per user |

SQL helper functions (use them in your RLS policies):

| Function | Returns |
|---|---|
| `public.current_household_id()` | The logged-in user's household id (or `NULL`) |
| `public.is_in_my_household(user_id)` | `true` if that user is a housemate (use for `assigned_to`, `paid_by`, split members) |

Full SQL: `supabase/migrations/20261112000000_auth_households.sql`.

**IDs are UUIDs** (strings in TypeScript), not integers.

---

## 2. Your tables: copy this template

New tables have RLS **on** automatically. **Until you add policies, every query returns `[]` with no error.**

Replace `chores` with your table name. Save the SQL in `supabase/migrations/<date>_<your_feature>.sql` too.

```sql
create table public.chores (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
               references public.households (id) on delete cascade,
  created_by   uuid not null default auth.uid()
               references public.profiles (id),
  assigned_to  uuid references public.profiles (id),   -- any user reference → profiles(id)
  title        text not null,
  created_at   timestamptz not null default now()
);

alter table public.chores enable row level security;

create policy "chores: read own household"
  on public.chores for select to authenticated
  using (household_id = (select public.current_household_id()));

create policy "chores: insert into own household"
  on public.chores for insert to authenticated
  with check (
    household_id = (select public.current_household_id())
    and created_by = (select auth.uid())
    and (assigned_to is null or public.is_in_my_household(assigned_to))
  );

create policy "chores: update own household"
  on public.chores for update to authenticated
  using (household_id = (select public.current_household_id()))
  with check (
    household_id = (select public.current_household_id())
    and (assigned_to is null or public.is_in_my_household(assigned_to))
  );

create policy "chores: delete own household"
  on public.chores for delete to authenticated
  using (household_id = (select public.current_household_id()));
```

Notes:

- Because of the `default`s, you **don't need to send `household_id` or `created_by`** when inserting — the database fills them in from the session.
- `on delete cascade` matters: when a household is deleted (last member leaves), its rows are cleaned up.
- If your table has no user column, drop the `is_in_my_household(...)` lines.
- For a child table without its own `household_id` (e.g. `expense_splits`), either add `household_id` too (simplest), or write the policy as `exists (select 1 from public.expenses e where e.id = expense_id and e.household_id = (select public.current_household_id()))`.

---

## 3. API routes

Put routes under `app/api/<feature>/route.ts`. Use the user's own Supabase client from the guard, so RLS applies automatically — **never use the secret/service_role key**.

```ts
// app/api/chores/route.ts
import { NextResponse } from "next/server";

import { apiError, dbError, readJson } from "@/lib/api/http";
import { requireHousehold } from "@/lib/auth/guards";

export async function GET() {
  const auth = await requireHousehold();       // 401 if logged out, 403 if no household
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const { data, error } = await supabase
    .from("chores")
    .select("*")
    .order("created_at", { ascending: false });   // RLS already limits to this household

  if (error) return dbError(error);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireHousehold();
  if (!auth.ok) return auth.response;

  const body = await readJson<{ title?: string; assignedTo?: string | null }>(request);
  const title = body?.title?.trim();
  if (!title) return apiError(400, "Title is required.");

  const { data, error } = await auth.supabase
    .from("chores")
    .insert({ title, assigned_to: body?.assignedTo ?? null })   // household_id filled by DB
    .select()
    .single();

  if (error) return dbError(error);   // e.g. assigning to a non-housemate → RLS error
  return NextResponse.json(data, { status: 201 });
}
```

Inside a guard, `auth.user` is:

```ts
{
  id: string;            // auth user id = profiles.id
  email: string;
  displayName: string;
  householdId: string;
  household: { id, name, inviteCode, role: "owner" | "member" };
}
```

**Rules**

1. Never trust a `householdId` sent from the browser — RLS uses the session.
2. For update/delete by id, check the result: `.update(...).eq("id", id).select()` returning `[]` means "not found or not yours" → return `404`.
3. Errors are always `{ "error": "message" }` (use `apiError` / `dbError`).

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Not logged in |
| 403 | No household / not allowed |
| 404 | Not found (including other households' rows) |
| 409 | Conflict |

---

## 4. Pages & components

Put pages under `app/(app)/<feature>/page.tsx`. The `(app)` layout guarantees the visitor is **logged in and in a household** (otherwise they're sent to `/auth/login` or `/onboarding`), and wraps them in Christine's sidebar + header.

**Client components** (`"use client"`):

```tsx
import { useCurrentUser, useHouseholdMembers } from "@/components/auth/current-user-provider";

export function AssigneePicker() {
  const me = useCurrentUser();             // me.id, me.displayName, me.householdId
  const members = useHouseholdMembers();   // [{ id, displayName, email, role, joinedAt }]

  return (
    <select defaultValue={me.id}>
      {members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.id === me.id ? "Me" : m.displayName}
        </option>
      ))}
    </select>
  );
}
```

**Server components** (async pages):

```tsx
import { getCurrentUser, getHouseholdMembers } from "@/lib/auth/current-user";

export default async function ChoresPage() {
  const user = await getCurrentUser();          // never null inside app/(app)/
  const members = await getHouseholdMembers();
  ...
}
```

Fetching your API from the browser: plain `fetch("/api/chores")` works — the session cookie is sent automatically (same origin).

To show a member's name for a row: `members.find((m) => m.id === chore.assigned_to)?.displayName ?? "Former member"` (people who left the household no longer appear in `members`).

---

## 5. Endpoints provided by Auth & Household

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/me` | — | current user (`householdId` may be `null`) |
| PATCH | `/api/profile` | `{ displayName }` | `{ displayName }` |
| POST | `/api/households` | `{ name }` | `201 { id, name, inviteCode }` |
| POST | `/api/households/join` | `{ inviteCode }` | `{ id, name }` |
| GET | `/api/households/me` | — | `{ id, name, inviteCode, myRole, members: [...] }` |
| PATCH | `/api/households/me` | `{ name }` | `{ name }` (owner only) |
| POST | `/api/households/invite-code` | — | `{ inviteCode }` (owner only; old code stops working) |
| POST | `/api/households/leave` | — | `204` |
| DELETE | `/api/households/members/:userId` | — | `204` (owner only) |

Pages: `/auth/login`, `/auth/sign-up`, `/onboarding` (create/join), `/household` (settings).

---

## 6. Testing access control

1. Sign up two accounts in two browsers (or one normal + one incognito window).
2. Each creates a different household.
3. Create a row in account A; confirm account B's API/page doesn't show it.
4. In account B, try `PATCH /api/<feature>/<A's row id>` — should be `404`.

---

## 7. One-time Supabase setup (Yuhan)

- **Run the migration:** Supabase → SQL Editor → paste `supabase/migrations/20261112000000_auth_households.sql` → Run.
- **Redirect URLs** (Authentication → URL Configuration): `http://localhost:3000/**` now; add `https://<vercel-domain>/**` after deploying.
- **Google sign-in (optional):** create an OAuth client in Google Cloud Console, paste Client ID/Secret in Authentication → Sign In / Providers → Google, add Supabase's callback URL to Google, then set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true` in `.env.local` / Vercel.
