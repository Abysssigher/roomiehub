-- =============================================================================
-- RoomieHub — Chores & Shopping List tables (proposal §4.1)
-- Schema: Shuyu Cai (Member 5, Phase 1 "建立 Migration")
-- Features built on top: Chores → Member 3, Shopping → Member 4
--
-- Run AFTER 20261112000000_auth_households.sql. Safe to re-run.
--
-- Plain CRUD goes straight through supabase-js; RLS does all the checking:
--   * household_id and created_by are filled in by the database — don't send them
--   * you can only see / change rows of your own household
--   * assigned_to must be a current housemate (or null)
--   * UPDATE is limited to the content columns listed in section 3
--
-- Need another column? Add a NEW migration file (don't edit this one after
-- it has been run), tell the team, and update docs/DATABASE.md.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table if not exists public.chores (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
               references public.households (id) on delete cascade,
  title        text not null check (char_length(trim(title)) between 1 and 100),
  assigned_to  uuid references public.profiles (id) on delete set null,
  due_date     date,
  status       text not null default 'pending' check (status in ('pending', 'completed')),
  created_by   uuid not null default auth.uid() references public.profiles (id),
  created_at   timestamptz not null default now()
);

create index if not exists chores_household_id_status_idx
  on public.chores (household_id, status, due_date);

create table if not exists public.shopping_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
               references public.households (id) on delete cascade,
  name         text not null check (char_length(trim(name)) between 1 and 100),
  quantity     integer not null default 1 check (quantity between 1 and 999),
  category     text check (category is null or char_length(category) between 1 and 40),
  purchased    boolean not null default false,
  created_by   uuid not null default auth.uid() references public.profiles (id),
  created_at   timestamptz not null default now()
);

create index if not exists shopping_items_household_id_purchased_idx
  on public.shopping_items (household_id, purchased);


-- -----------------------------------------------------------------------------
-- 2. Row Level Security (template from docs/AUTH_CONTRACT.md §2)
-- -----------------------------------------------------------------------------

alter table public.chores         enable row level security;
alter table public.shopping_items enable row level security;

-- chores
drop policy if exists "chores: read own household" on public.chores;
create policy "chores: read own household"
  on public.chores for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists "chores: insert into own household" on public.chores;
create policy "chores: insert into own household"
  on public.chores for insert to authenticated
  with check (
    household_id = (select public.current_household_id())
    and created_by = (select auth.uid())
    and (assigned_to is null or public.is_in_my_household(assigned_to))
  );

drop policy if exists "chores: update own household" on public.chores;
create policy "chores: update own household"
  on public.chores for update to authenticated
  using (household_id = (select public.current_household_id()))
  with check (
    household_id = (select public.current_household_id())
    and (assigned_to is null or public.is_in_my_household(assigned_to))
  );

drop policy if exists "chores: delete own household" on public.chores;
create policy "chores: delete own household"
  on public.chores for delete to authenticated
  using (household_id = (select public.current_household_id()));

-- shopping_items
drop policy if exists "shopping_items: read own household" on public.shopping_items;
create policy "shopping_items: read own household"
  on public.shopping_items for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists "shopping_items: insert into own household" on public.shopping_items;
create policy "shopping_items: insert into own household"
  on public.shopping_items for insert to authenticated
  with check (
    household_id = (select public.current_household_id())
    and created_by = (select auth.uid())
  );

drop policy if exists "shopping_items: update own household" on public.shopping_items;
create policy "shopping_items: update own household"
  on public.shopping_items for update to authenticated
  using (household_id = (select public.current_household_id()))
  with check (household_id = (select public.current_household_id()));

drop policy if exists "shopping_items: delete own household" on public.shopping_items;
create policy "shopping_items: delete own household"
  on public.shopping_items for delete to authenticated
  using (household_id = (select public.current_household_id()));


-- -----------------------------------------------------------------------------
-- 3. Privileges: revoke everything Supabase grants by default (incl. TRUNCATE,
--    which ignores RLS), then allow exactly what the features need.
-- -----------------------------------------------------------------------------

revoke all on public.chores, public.shopping_items from anon, authenticated;

grant select, insert, delete on public.chores, public.shopping_items to authenticated;
grant update (title, assigned_to, due_date, status) on public.chores to authenticated;
grant update (name, quantity, category, purchased) on public.shopping_items to authenticated;
