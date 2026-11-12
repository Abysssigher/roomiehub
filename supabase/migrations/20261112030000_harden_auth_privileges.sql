-- =============================================================================
-- RoomieHub — Tighten table privileges on the auth/household tables
-- Author: Shuyu Cai — needs review from Yuhan Wu (owner of the auth migration)
--
-- 20261112000000_auth_households.sql revokes insert/update/delete, but
-- Supabase's default grants also give `authenticated` TRUNCATE (ignores RLS),
-- TRIGGER and REFERENCES, and leave INSERT/DELETE on profiles. Nothing in the
-- app needs those. This resets the grants to exactly what the app uses;
-- RLS policies are unchanged. Safe to re-run.
-- =============================================================================

revoke all on public.profiles, public.households, public.household_members
  from anon, authenticated;

grant select on public.profiles, public.households, public.household_members
  to authenticated;

-- PATCH /api/profile and PATCH /api/households/me
grant update (display_name) on public.profiles   to authenticated;
grant update (name)         on public.households to authenticated;
