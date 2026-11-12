-- =============================================================================
-- RoomieHub — Auth & Household schema
-- Owner: Yuhan Wu (Member 2)
--
-- Run this ONCE in the Supabase SQL Editor before any other module's tables.
-- It is safe to re-run: every statement is idempotent.
--
-- What this creates
--   Tables     profiles, households, household_members
--   Helpers    current_household_id(), is_in_my_household(uuid)
--              → use these in YOUR tables' RLS policies (see docs/AUTH_CONTRACT.md)
--   RPCs       create_household, join_household, leave_household,
--              regenerate_invite_code, remove_household_member
--   Trigger    a profile row is created automatically for every new auth user
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

-- One row per auth user. auth.users is managed by Supabase Auth; this table
-- holds the public-facing info (display name) that housemates can see.
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text not null check (char_length(display_name) between 1 and 50),
  created_at   timestamptz not null default now()
);

create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{8}$'),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- user_id is UNIQUE → a user belongs to at most one household (project scope).
create table if not exists public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id      uuid not null unique references public.profiles (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

create index if not exists household_members_household_id_idx
  on public.household_members (household_id);


-- -----------------------------------------------------------------------------
-- 2. Helper functions for RLS (used by every module)
--
-- SECURITY DEFINER lets these read household_members without triggering
-- household_members' own RLS (which would otherwise recurse).
-- -----------------------------------------------------------------------------

-- The household the logged-in user belongs to, or NULL.
create or replace function public.current_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select hm.household_id
  from public.household_members hm
  where hm.user_id = auth.uid()
$$;

-- TRUE if p_user_id is in the same household as the logged-in user.
-- Use it to validate assigned_to / paid_by / split members.
create or replace function public.is_in_my_household(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members hm
    where hm.user_id = p_user_id
      and hm.household_id = public.current_household_id()
  )
$$;

-- Internal: random 8-char code without look-alike characters (no 0/O/1/I/L).
create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households h where h.invite_code = code);
  end loop;
  return code;
end;
$$;


-- -----------------------------------------------------------------------------
-- 3. Profile auto-creation
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),   -- Google
        nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        'Roommate'
      ),
      50
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for accounts created before this migration.
insert into public.profiles (id, email, display_name)
select
  u.id,
  coalesce(u.email, ''),
  left(
    coalesce(
      nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Roommate'
    ),
    50
  )
from auth.users u
on conflict (id) do nothing;


-- A household with no members left (e.g. its last user deleted their account)
-- is removed, together with all of its data via ON DELETE CASCADE.
create or replace function public.cleanup_empty_household()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.household_members where household_id = old.household_id) then
    delete from public.households where id = old.household_id;
  end if;
  return null;
end;
$$;

drop trigger if exists on_household_member_deleted on public.household_members;
create trigger on_household_member_deleted
  after delete on public.household_members
  for each row execute function public.cleanup_empty_household();


-- -----------------------------------------------------------------------------
-- 4. Row Level Security
--
-- Inserts/deletes on households and household_members only happen through
-- the RPCs in section 5, so there are deliberately no INSERT/DELETE policies.
-- -----------------------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.households        enable row level security;
alter table public.household_members enable row level security;

-- profiles: see yourself + your housemates; edit only yourself.
drop policy if exists "profiles: read self and housemates" on public.profiles;
create policy "profiles: read self and housemates"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_in_my_household(id));

drop policy if exists "profiles: update self" on public.profiles;
create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- households: see only your own.
drop policy if exists "households: read own" on public.households;
create policy "households: read own"
  on public.households for select to authenticated
  using (id = (select public.current_household_id()));

-- households: only the owner can rename (invite code changes go through RPC).
drop policy if exists "households: owner can update" on public.households;
create policy "households: owner can update"
  on public.households for update to authenticated
  using (
    exists (
      select 1 from public.household_members hm
      where hm.household_id = households.id
        and hm.user_id = (select auth.uid())
        and hm.role = 'owner'
    )
  )
  with check (id = (select public.current_household_id()));

-- household_members: see the member list of your own household.
drop policy if exists "household_members: read own household" on public.household_members;
create policy "household_members: read own household"
  on public.household_members for select to authenticated
  using (household_id = (select public.current_household_id()));

-- Column-level grants: clients may only change these columns directly.
revoke update on public.profiles   from authenticated, anon;
revoke update on public.households from authenticated, anon;
grant  update (display_name) on public.profiles   to authenticated;
grant  update (name)         on public.households to authenticated;
grant  select on public.profiles, public.households, public.household_members to authenticated;
revoke insert, delete on public.households, public.household_members from authenticated, anon;
revoke update on public.household_members from authenticated, anon;
revoke all on public.profiles, public.households, public.household_members from anon;


-- -----------------------------------------------------------------------------
-- 5. RPCs (called from the API routes)
--
-- Errors are raised with a stable code in the message so the API layer can
-- map them to HTTP statuses:
--   NOT_AUTHENTICATED → 401   INVALID_NAME → 400   INVALID_INVITE_CODE → 404
--   ALREADY_IN_HOUSEHOLD → 409   NOT_IN_HOUSEHOLD → 403   NOT_OWNER → 403
--   MEMBER_NOT_FOUND → 404   CANNOT_REMOVE_SELF → 400
-- -----------------------------------------------------------------------------

create or replace function public.create_household(p_name text)
returns public.households
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean_name text := trim(coalesce(p_name, ''));
  new_household public.households;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if char_length(clean_name) not between 1 and 60 then
    raise exception 'INVALID_NAME';
  end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'ALREADY_IN_HOUSEHOLD';
  end if;

  insert into public.households (name, invite_code, created_by)
  values (clean_name, public.generate_invite_code(), uid)
  returning * into new_household;

  insert into public.household_members (household_id, user_id, role)
  values (new_household.id, uid, 'owner');

  return new_household;
end;
$$;

create or replace function public.join_household(p_invite_code text)
returns public.households
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  -- accept "abcd-efgh", " ABCD EFGH " etc.
  clean_code text := upper(regexp_replace(coalesce(p_invite_code, ''), '[^A-Za-z0-9]', '', 'g'));
  target public.households;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'ALREADY_IN_HOUSEHOLD';
  end if;

  select * into target from public.households where invite_code = clean_code;
  if not found then
    raise exception 'INVALID_INVITE_CODE';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (target.id, uid, 'member');

  return target;
end;
$$;

-- Leaving: if you were the last member the household (and, through
-- ON DELETE CASCADE, all of its chores/items/expenses) is deleted.
-- If the owner leaves, ownership passes to the longest-standing member.
create or replace function public.leave_household()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me public.household_members;
  next_owner uuid;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into me from public.household_members where user_id = uid;
  if not found then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;

  delete from public.household_members where user_id = uid;

  if not exists (select 1 from public.household_members where household_id = me.household_id) then
    delete from public.households where id = me.household_id;
  elsif me.role = 'owner' then
    select user_id into next_owner
    from public.household_members
    where household_id = me.household_id
    order by joined_at, user_id
    limit 1;

    update public.household_members set role = 'owner' where user_id = next_owner;
  end if;
end;
$$;

create or replace function public.regenerate_invite_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me public.household_members;
  new_code text;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  select * into me from public.household_members where user_id = uid;
  if not found then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;
  if me.role <> 'owner' then
    raise exception 'NOT_OWNER';
  end if;

  new_code := public.generate_invite_code();
  update public.households set invite_code = new_code where id = me.household_id;
  return new_code;
end;
$$;

create or replace function public.remove_household_member(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  me public.household_members;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  select * into me from public.household_members where user_id = uid;
  if not found then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;
  if me.role <> 'owner' then
    raise exception 'NOT_OWNER';
  end if;
  if p_user_id = uid then
    raise exception 'CANNOT_REMOVE_SELF';
  end if;

  delete from public.household_members
  where user_id = p_user_id and household_id = me.household_id;
  if not found then
    raise exception 'MEMBER_NOT_FOUND';
  end if;
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. Function privileges: logged-in users only.
-- -----------------------------------------------------------------------------

revoke execute on function
  public.current_household_id(),
  public.is_in_my_household(uuid),
  public.generate_invite_code(),
  public.handle_new_user(),
  public.cleanup_empty_household(),
  public.create_household(text),
  public.join_household(text),
  public.leave_household(),
  public.regenerate_invite_code(),
  public.remove_household_member(uuid)
from public, anon;

grant execute on function
  public.current_household_id(),
  public.is_in_my_household(uuid),
  public.create_household(text),
  public.join_household(text),
  public.leave_household(),
  public.regenerate_invite_code(),
  public.remove_household_member(uuid)
to authenticated;
