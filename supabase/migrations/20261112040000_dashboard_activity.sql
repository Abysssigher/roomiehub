-- =============================================================================
-- RoomieHub — Dashboard summary, activity feed, completion tracking
-- Owner: Shuyu Cai (Member 5, database)
--
-- Run AFTER 20261112030000. Safe to re-run.
--
-- What this adds
--   chores          completed_at, completed_by    (set by trigger, read-only)
--   shopping_items  purchased_at, purchased_by    (set by trigger, read-only)
--   Trigger         when someone leaves, their PENDING chores become unassigned
--   Read fns        get_dashboard_summary(p_tz)   one call for every dashboard number
--                   get_recent_activity(p_limit)  "Alex completed Take out the trash"
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Who completed / purchased, and when
--
-- Clients only change `status` / `purchased`; these triggers fill in the rest.
-- The columns aren't in the UPDATE grants, so they can't be forged.
-- -----------------------------------------------------------------------------

alter table public.chores
  add column if not exists completed_at timestamptz,
  add column if not exists completed_by uuid references public.profiles (id) on delete set null;

alter table public.shopping_items
  add column if not exists purchased_at timestamptz,
  add column if not exists purchased_by uuid references public.profiles (id) on delete set null;

create or replace function public.track_chore_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status is distinct from 'completed' then
      new.completed_at := now();
      new.completed_by := auth.uid();
    else
      new.completed_at := old.completed_at;
      new.completed_by := old.completed_by;
    end if;
  else
    new.completed_at := null;
    new.completed_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists track_chore_completion on public.chores;
create trigger track_chore_completion
  before insert or update on public.chores
  for each row execute function public.track_chore_completion();

create or replace function public.track_item_purchase()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.purchased then
    if tg_op = 'INSERT' or not old.purchased then
      new.purchased_at := now();
      new.purchased_by := auth.uid();
    else
      new.purchased_at := old.purchased_at;
      new.purchased_by := old.purchased_by;
    end if;
  else
    new.purchased_at := null;
    new.purchased_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists track_item_purchase on public.shopping_items;
create trigger track_item_purchase
  before insert or update on public.shopping_items
  for each row execute function public.track_item_purchase();


-- -----------------------------------------------------------------------------
-- 2. Someone leaves → unassign their unfinished chores in that household.
--    Completed chores keep their assignee as history.
-- -----------------------------------------------------------------------------

create or replace function public.unassign_chores_of_leaver()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chores
  set assigned_to = null
  where household_id = old.household_id
    and assigned_to = old.user_id
    and status = 'pending';
  return null;
end;
$$;

drop trigger if exists unassign_chores_of_leaver on public.household_members;
create trigger unassign_chores_of_leaver
  after delete on public.household_members
  for each row execute function public.unassign_chores_of_leaver();


-- -----------------------------------------------------------------------------
-- 3. get_dashboard_summary(p_tz)
--
-- Every number on the dashboard cards in one round trip. "Today", "this week"
-- and "this month" are computed in p_tz (an IANA zone like 'America/Chicago').
-- Runs as the caller, so RLS applies.
-- -----------------------------------------------------------------------------

create or replace function public.get_dashboard_summary(p_tz text default 'America/Chicago')
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hid uuid := public.current_household_id();
  today date;
  month_start timestamptz;
  last_month_start timestamptz;
  result jsonb;
begin
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if hid is null then
    raise exception 'NOT_IN_HOUSEHOLD';
  end if;

  today := (now() at time zone p_tz)::date;
  month_start := (date_trunc('month', today)::timestamp) at time zone p_tz;
  last_month_start := (date_trunc('month', today - interval '1 month')::timestamp) at time zone p_tz;

  select jsonb_build_object(
    'today', today,
    'household', (
      select jsonb_build_object('id', h.id, 'name', h.name)
      from public.households h where h.id = hid
    ),
    'memberCount', (
      select count(*) from public.household_members hm where hm.household_id = hid
    ),
    'chores', (
      select jsonb_build_object(
        'pending',       count(*) filter (where c.status = 'pending'),
        'dueThisWeek',   count(*) filter (where c.status = 'pending' and c.due_date between today and today + 6),
        'overdue',       count(*) filter (where c.status = 'pending' and c.due_date < today),
        'mine',          count(*) filter (where c.status = 'pending' and c.assigned_to = uid),
        'unassigned',    count(*) filter (where c.status = 'pending' and c.assigned_to is null),
        'completedThisWeek', count(*) filter (where c.status = 'completed' and c.completed_at >= (today - 6)::timestamp at time zone p_tz)
      )
      from public.chores c where c.household_id = hid
    ),
    'shopping', (
      select jsonb_build_object(
        'total',  count(*),
        'needed', count(*) filter (where not s.purchased)
      )
      from public.shopping_items s where s.household_id = hid
    ),
    'expenses', jsonb_build_object(
      'myNetCents', coalesce((
        select b.net_cents from public.get_household_balances() b where b.user_id = uid
      ), 0),
      'thisMonthCents', (
        select coalesce(sum(e.amount_cents), 0) from public.expenses e
        where e.household_id = hid and e.created_at >= month_start
      ),
      'lastMonthCents', (
        select coalesce(sum(e.amount_cents), 0) from public.expenses e
        where e.household_id = hid and e.created_at >= last_month_start and e.created_at < month_start
      ),
      'openDisputes', (
        select count(*) from public.expense_shares s
        where s.household_id = hid and s.disputed_at is not null
      )
    )
  ) into result;

  return result;
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. get_recent_activity(p_limit)
--
-- A feed built from the existing tables (no separate log to keep in sync).
-- Deleted rows simply drop out of the feed. Runs as the caller (RLS applies).
--
--   kind               actor_id        subject        amount_cents  other_user_id
--   member_joined      who joined      —              —             —
--   chore_added        created_by      title          —             assigned_to
--   chore_completed    completed_by    title          —             —
--   item_added         created_by      name           —             —
--   item_purchased     purchased_by    name           —             —
--   expense_added      created_by      description    amount        paid_by
--   payment_recorded   from_user       —              amount        to_user
-- -----------------------------------------------------------------------------

create or replace function public.get_recent_activity(p_limit integer default 10)
returns table (
  kind          text,
  actor_id      uuid,
  subject       text,
  amount_cents  integer,
  other_user_id uuid,
  item_id       uuid,
  occurred_at   timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with hid as (select public.current_household_id() as id)
  select * from (
    select 'member_joined', hm.user_id, null::text, null::integer, null::uuid, hm.user_id, hm.joined_at
    from public.household_members hm, hid where hm.household_id = hid.id
    union all
    select 'chore_added', c.created_by, c.title, null, c.assigned_to, c.id, c.created_at
    from public.chores c, hid where c.household_id = hid.id
    union all
    select 'chore_completed', c.completed_by, c.title, null, null, c.id, c.completed_at
    from public.chores c, hid where c.household_id = hid.id and c.completed_at is not null
    union all
    select 'item_added', s.created_by, s.name, null, null, s.id, s.created_at
    from public.shopping_items s, hid where s.household_id = hid.id
    union all
    select 'item_purchased', s.purchased_by, s.name, null, null, s.id, s.purchased_at
    from public.shopping_items s, hid where s.household_id = hid.id and s.purchased_at is not null
    union all
    select 'expense_added', e.created_by, e.description, e.amount_cents, e.paid_by, e.id, e.created_at
    from public.expenses e, hid where e.household_id = hid.id
    union all
    select 'payment_recorded', st.from_user, null, st.amount_cents, st.to_user, st.id, st.created_at
    from public.settlements st, hid where st.household_id = hid.id
  ) feed (kind, actor_id, subject, amount_cents, other_user_id, item_id, occurred_at)
  order by occurred_at desc
  limit least(greatest(coalesce(p_limit, 10), 1), 50)
$$;


-- -----------------------------------------------------------------------------
-- 5. Privileges
-- -----------------------------------------------------------------------------

revoke execute on function
  public.track_chore_completion(),
  public.track_item_purchase(),
  public.unassign_chores_of_leaver(),
  public.get_dashboard_summary(text),
  public.get_recent_activity(integer)
from public, anon, authenticated;

grant execute on function
  public.get_dashboard_summary(text),
  public.get_recent_activity(integer)
to authenticated;
