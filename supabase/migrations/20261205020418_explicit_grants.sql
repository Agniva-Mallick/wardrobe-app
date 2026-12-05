-- Explicit privileges for signed-in users (the `authenticated` role).
--
-- Until now the app relied on Supabase's default privileges, which give anon, authenticated
-- and service_role ALL on every new public table (including TRUNCATE, which ignores RLS).
-- Whether that default applies depends on the project's "expose new tables" setting, so a
-- hosted project created with it off would see "permission denied" everywhere.
--
-- Here each table first loses everything, then gets back exactly what its RLS policies need.
-- The result is the same whatever the platform default is, and the grants read as a spec:
-- they mirror the revokes in 20261125040903_rls_policies.sql (anon: nothing; profiles: no
-- insert/delete; suggestion_events: append-only plus the reaction columns).
--
-- A new table in a later slice needs its own revoke + grant block like the one below;
-- supabase/tests/database/05_privileges.test.sql fails until it has one.

grant usage on schema public to authenticated;

revoke all on
  public.profiles,
  public.items,
  public.outfits,
  public.outfit_items,
  public.wear_logs,
  public.wear_log_items,
  public.planned_events,
  public.suggestion_events
from authenticated;

-- Created by the sign-up trigger and removed with the account, so no insert/delete.
grant select, update on public.profiles to authenticated;

-- Plain user-owned tables: full CRUD (RLS limits it to the caller's rows).
grant select, insert, update, delete on
  public.items,
  public.outfits,
  public.outfit_items,
  public.wear_logs,
  public.planned_events
to authenticated;

-- A worn item is either in the log or not: nothing to update.
grant select, insert, delete on public.wear_log_items to authenticated;

-- Append-only training log: insert, read, and record the reaction. `revoke all` above also
-- removed the earlier column grant, so it is restated.
grant select, insert on public.suggestion_events to authenticated;
grant update (action, acted_at) on public.suggestion_events to authenticated;
