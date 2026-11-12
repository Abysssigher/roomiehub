-- =============================================================================
-- RoomieHub — Expenses, splits & settlements
-- Owner: Shuyu Cai (Member 5)
--
-- Run AFTER 20261112000000_auth_households.sql (uses current_household_id()
-- and is_in_my_household()). Safe to re-run: every statement is idempotent.
--
-- What this creates
--   Tables     expenses, expense_shares, settlements
--   RPCs       create_expense, update_expense, set_share_dispute, record_settlement
--   Read fn    get_household_balances()   ← use this for "My Balance" etc.
--
-- Money rules (see proposal §4.3)
--   * USD only, stored as integer cents — never floats.
--   * Equal split only. Leftover cents go one each to participants in
--     ascending user_id order, so shares always add up to the expense amount.
--   * Expense + shares are written in one transaction (inside the RPC).
--   * Balance = paid − owed + settlements sent − settlements received.
--     Positive → the household owes you; negative → you owe.
--   * Anyone in a split can flag their share as disputed. It's a visible flag
--     only (balances don't change); editing the expense re-splits it and
--     clears the flags, deleting it removes it.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
               references public.households (id) on delete cascade,
  description  text not null check (char_length(description) between 1 and 100),
  -- up to $100,000.00
  amount_cents integer not null check (amount_cents between 1 and 10000000),
  paid_by      uuid not null references public.profiles (id),
  created_by   uuid not null default auth.uid() references public.profiles (id),
  created_at   timestamptz not null default now()
);

create index if not exists expenses_household_id_created_at_idx
  on public.expenses (household_id, created_at desc);

-- household_id is copied from the expense so RLS stays a simple column check.
create table if not exists public.expense_shares (
  expense_id   uuid not null references public.expenses (id) on delete cascade,
  user_id      uuid not null references public.profiles (id),
  household_id uuid not null references public.households (id) on delete cascade,
  share_cents  integer not null check (share_cents >= 0),
  disputed_at  timestamptz,
  primary key (expense_id, user_id)
);

create index if not exists expense_shares_household_id_idx
  on public.expense_shares (household_id);

create table if not exists public.settlements (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
               references public.households (id) on delete cascade,
  from_user    uuid not null references public.profiles (id),
  to_user      uuid not null references public.profiles (id),
  amount_cents integer not null check (amount_cents between 1 and 10000000),
  created_by   uuid not null default auth.uid() references public.profiles (id),
  created_at   timestamptz not null default now(),
  check (from_user <> to_user)
);

create index if not exists settlements_household_id_created_at_idx
  on public.settlements (household_id, created_at desc);


-- -----------------------------------------------------------------------------
-- 2. Row Level Security
--
-- Inserts and updates only happen through the RPCs in section 3 (they need
-- validation and must write several rows atomically), so clients get SELECT
-- and DELETE only.
-- -----------------------------------------------------------------------------

alter table public.expenses       enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements    enable row level security;

drop policy if exists "expenses: read own household" on public.expenses;
create policy "expenses: read own household"
  on public.expenses for select to authenticated
  using (household_id = (select public.current_household_id()));

-- Whoever recorded the expense, or whoever paid it, may delete it.
-- Its shares are removed by ON DELETE CASCADE.
drop policy if exists "expenses: creator or payer can delete" on public.expenses;
create policy "expenses: creator or payer can delete"
  on public.expenses for delete to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select auth.uid()) in (created_by, paid_by)
  );

drop policy if exists "expense_shares: read own household" on public.expense_shares;
create policy "expense_shares: read own household"
  on public.expense_shares for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists "settlements: read own household" on public.settlements;
create policy "settlements: read own household"
  on public.settlements for select to authenticated
  using (household_id = (select public.current_household_id()));

-- Either side of a payment can undo it, so a payment one person recorded
-- without it really happening can be removed by the other.
drop policy if exists "settlements: creator can delete" on public.settlements;
drop policy if exists "settlements: either party can delete" on public.settlements;
create policy "settlements: either party can delete"
  on public.settlements for delete to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select auth.uid()) in (from_user, to_user)
  );

-- revoke ALL (not just insert/update/delete): Supabase's default grants also
-- include TRUNCATE, which ignores RLS.
revoke all on public.expenses, public.expense_shares, public.settlements
  from anon, authenticated;
grant select on public.expenses, public.expense_shares, public.settlements to authenticated;
grant delete on public.expenses, public.settlements to authenticated;


-- -----------------------------------------------------------------------------
-- 3. RPCs (called from app/api/expenses/* and app/api/settlements/*)
--
-- Error codes (mapped to HTTP statuses in features/expenses/errors.ts):
--   NOT_AUTHENTICATED → 401   NOT_IN_HOUSEHOLD → 403
--   INVALID_DESCRIPTION → 400   INVALID_AMOUNT → 400
--   INVALID_PAYER → 400   INVALID_PARTICIPANTS → 400   INVALID_SETTLEMENT → 400
--   EXPENSE_NOT_FOUND → 404   NOT_ALLOWED → 403   EXPENSE_LOCKED → 409
-- -----------------------------------------------------------------------------

-- Internal: validate input and (re)write the shares of one expense.
-- Not callable by clients; create_expense / update_expense call it.
create or replace function public.write_expense_shares(
  p_expense_id      uuid,
  p_household_id    uuid,
  p_amount_cents    integer,
  p_participant_ids uuid[]
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  ids uuid[];
  n integer;
begin
  -- de-duplicate and sort: the sort order decides who gets leftover cents
  select array_agg(distinct x order by x) into ids
  from unnest(coalesce(p_participant_ids, '{}')) as x
  where x is not null;

  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then
    raise exception 'INVALID_PARTICIPANTS';
  end if;

  if exists (
    select 1 from unnest(ids) as x
    where not exists (
      select 1 from public.household_members hm
      where hm.user_id = x and hm.household_id = p_household_id
    )
  ) then
    raise exception 'INVALID_PARTICIPANTS';
  end if;

  delete from public.expense_shares where expense_id = p_expense_id;

  -- e.g. 1000 cents / 3 → 334, 333, 333
  insert into public.expense_shares (expense_id, user_id, household_id, share_cents)
  select
    p_expense_id,
    ids[i],
    p_household_id,
    p_amount_cents / n + case when i <= p_amount_cents % n then 1 else 0 end
  from generate_subscripts(ids, 1) as i;
end;
$$;

-- Internal: shared validation for create/update.
create or replace function public.check_expense_input(
  p_household_id uuid,
  p_description  text,
  p_amount_cents integer,
  p_paid_by      uuid
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean text := trim(coalesce(p_description, ''));
begin
  if char_length(clean) not between 1 and 100 then
    raise exception 'INVALID_DESCRIPTION';
  end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 10000000 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_paid_by is null or not exists (
    select 1 from public.household_members hm
    where hm.user_id = p_paid_by and hm.household_id = p_household_id
  ) then
    raise exception 'INVALID_PAYER';
  end if;
  return clean;
end;
$$;

create or replace function public.create_expense(
  p_description     text,
  p_amount_cents    integer,
  p_paid_by         uuid,
  p_participant_ids uuid[]
)
returns public.expenses
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hid uuid;
  clean text;
  new_expense public.expenses;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  hid := public.current_household_id();
  if hid is null then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;

  clean := public.check_expense_input(hid, p_description, p_amount_cents, p_paid_by);

  insert into public.expenses (household_id, description, amount_cents, paid_by, created_by)
  values (hid, clean, p_amount_cents, p_paid_by, uid)
  returning * into new_expense;

  perform public.write_expense_shares(new_expense.id, hid, p_amount_cents, p_participant_ids);

  return new_expense;
end;
$$;

-- Replaces description, amount, payer and participants; shares are re-split.
-- Same permission as delete: the creator or the payer.
-- Expenses involving someone who has left are locked: re-saving them would
-- drop that person's share or change the payer. They can still be deleted.
create or replace function public.update_expense(
  p_expense_id      uuid,
  p_description     text,
  p_amount_cents    integer,
  p_paid_by         uuid,
  p_participant_ids uuid[]
)
returns public.expenses
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hid uuid;
  clean text;
  existing public.expenses;
  updated public.expenses;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  hid := public.current_household_id();
  if hid is null then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;

  select * into existing
  from public.expenses
  where id = p_expense_id and household_id = hid
  for update;
  if not found then
    raise exception 'EXPENSE_NOT_FOUND';
  end if;
  if uid not in (existing.created_by, existing.paid_by) then
    raise exception 'NOT_ALLOWED';
  end if;
  if exists (
    select x.user_id
    from (
      select existing.paid_by as user_id
      union
      select s.user_id from public.expense_shares s where s.expense_id = p_expense_id
    ) x
    where not exists (
      select 1 from public.household_members hm
      where hm.user_id = x.user_id and hm.household_id = hid
    )
  ) then
    raise exception 'EXPENSE_LOCKED';
  end if;

  clean := public.check_expense_input(hid, p_description, p_amount_cents, p_paid_by);

  update public.expenses
  set description = clean, amount_cents = p_amount_cents, paid_by = p_paid_by
  where id = p_expense_id
  returning * into updated;

  perform public.write_expense_shares(p_expense_id, hid, p_amount_cents, p_participant_ids);

  return updated;
end;
$$;

-- Flag (or un-flag) the caller's own share of an expense as disputed.
create or replace function public.set_share_dispute(p_expense_id uuid, p_disputed boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hid uuid;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  hid := public.current_household_id();
  if hid is null then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;

  update public.expense_shares
  set disputed_at = case when coalesce(p_disputed, false) then coalesce(disputed_at, now()) end
  where expense_id = p_expense_id and user_id = uid and household_id = hid;
  if not found then
    raise exception 'EXPENSE_NOT_FOUND';
  end if;
end;
$$;

-- Record a payment between the caller and someone else ("I paid Sam" or
-- "Sam paid me"); no real money moves. The other person must be a current
-- housemate, or a former one who still has expenses/payments in this
-- household (so debts with someone who moved out can still be settled).
create or replace function public.record_settlement(
  p_from_user    uuid,
  p_to_user      uuid,
  p_amount_cents integer
)
returns public.settlements
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hid uuid;
  other uuid;
  new_settlement public.settlements;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  hid := public.current_household_id();
  if hid is null then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 10000000 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_from_user is null or p_to_user is null
     or p_from_user = p_to_user
     or uid not in (p_from_user, p_to_user)
  then
    raise exception 'INVALID_SETTLEMENT';
  end if;

  other := case when p_from_user = uid then p_to_user else p_from_user end;
  if not (
    exists (select 1 from public.household_members hm
            where hm.household_id = hid and hm.user_id = other)
    or exists (select 1 from public.expenses e
               where e.household_id = hid and e.paid_by = other)
    or exists (select 1 from public.expense_shares s
               where s.household_id = hid and s.user_id = other)
    or exists (select 1 from public.settlements st
               where st.household_id = hid and other in (st.from_user, st.to_user))
  ) then
    raise exception 'INVALID_SETTLEMENT';
  end if;

  insert into public.settlements (household_id, from_user, to_user, amount_cents, created_by)
  values (hid, p_from_user, p_to_user, p_amount_cents, uid)
  returning * into new_settlement;

  return new_settlement;
end;
$$;

-- Net balance of everyone in the current household, plus anyone who has left
-- but still appears in its expenses or settlements. Runs as the caller, so
-- RLS applies. Sum of net_cents over all rows is always 0.
create or replace function public.get_household_balances()
returns table (
  user_id      uuid,
  paid_cents   bigint,
  owed_cents   bigint,
  sent_cents   bigint,
  received_cents bigint,
  net_cents    bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with hid as (
    select public.current_household_id() as id
  ),
  entries as (
    select e.paid_by as user_id, e.amount_cents::bigint as paid, 0::bigint as owed,
           0::bigint as sent, 0::bigint as received
    from public.expenses e, hid where e.household_id = hid.id
    union all
    select s.user_id, 0, s.share_cents, 0, 0
    from public.expense_shares s, hid where s.household_id = hid.id
    union all
    select st.from_user, 0, 0, st.amount_cents, 0
    from public.settlements st, hid where st.household_id = hid.id
    union all
    select st.to_user, 0, 0, 0, st.amount_cents
    from public.settlements st, hid where st.household_id = hid.id
    union all
    select hm.user_id, 0, 0, 0, 0
    from public.household_members hm, hid where hm.household_id = hid.id
  )
  select
    user_id,
    sum(paid)::bigint,
    sum(owed)::bigint,
    sum(sent)::bigint,
    sum(received)::bigint,
    (sum(paid) - sum(owed) + sum(sent) - sum(received))::bigint
  from entries
  group by user_id
  order by user_id
$$;


-- -----------------------------------------------------------------------------
-- 4. Function privileges: logged-in users only; internals not callable at all.
-- -----------------------------------------------------------------------------

revoke execute on function
  public.write_expense_shares(uuid, uuid, integer, uuid[]),
  public.check_expense_input(uuid, text, integer, uuid),
  public.create_expense(text, integer, uuid, uuid[]),
  public.update_expense(uuid, text, integer, uuid, uuid[]),
  public.set_share_dispute(uuid, boolean),
  public.record_settlement(uuid, uuid, integer),
  public.get_household_balances()
from public, anon, authenticated;

grant execute on function
  public.create_expense(text, integer, uuid, uuid[]),
  public.update_expense(uuid, text, integer, uuid, uuid[]),
  public.set_share_dispute(uuid, boolean),
  public.record_settlement(uuid, uuid, integer),
  public.get_household_balances()
to authenticated;
