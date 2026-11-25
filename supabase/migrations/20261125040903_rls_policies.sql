-- Row Level Security: every user can read and write only their own rows.
--
-- `(select auth.uid())` instead of bare `auth.uid()`: Postgres evaluates the sub-select once per
-- query instead of once per row (Supabase's recommended RLS performance pattern).
-- Policies are `to authenticated` only; signed-out (anon) requests get no table privileges at all.

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.wear_logs enable row level security;
alter table public.wear_log_items enable row level security;
alter table public.planned_events enable row level security;
alter table public.suggestion_events enable row level security;

-- Signed-out visitors can't touch any app table (belt and braces on top of RLS).
revoke all on
  public.profiles,
  public.items,
  public.outfits,
  public.outfit_items,
  public.wear_logs,
  public.wear_log_items,
  public.planned_events,
  public.suggestion_events
from anon;

-- ---------------------------------------------------------------------------------------------
-- profiles: created by the sign-up trigger, removed with the account. Read/update own only.
-- ---------------------------------------------------------------------------------------------

revoke insert, delete on public.profiles from authenticated;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- Plain user-owned tables: full CRUD on own rows.
-- ---------------------------------------------------------------------------------------------

create policy "items: read own" on public.items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "items: insert own" on public.items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "items: update own" on public.items
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "items: delete own" on public.items
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "outfits: read own" on public.outfits
  for select to authenticated using (user_id = (select auth.uid()));
create policy "outfits: insert own" on public.outfits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "outfits: update own" on public.outfits
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "outfits: delete own" on public.outfits
  for delete to authenticated using (user_id = (select auth.uid()));

-- Child tables: the composite foreign keys guarantee the parent and the item have the same
-- user_id as the row, so checking user_id here is enough.
create policy "outfit_items: read own" on public.outfit_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "outfit_items: insert own" on public.outfit_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "outfit_items: update own" on public.outfit_items
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "outfit_items: delete own" on public.outfit_items
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "wear_logs: read own" on public.wear_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "wear_logs: insert own" on public.wear_logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "wear_logs: update own" on public.wear_logs
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "wear_logs: delete own" on public.wear_logs
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "wear_log_items: read own" on public.wear_log_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "wear_log_items: insert own" on public.wear_log_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "wear_log_items: delete own" on public.wear_log_items
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "planned_events: read own" on public.planned_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "planned_events: insert own" on public.planned_events
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "planned_events: update own" on public.planned_events
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "planned_events: delete own" on public.planned_events
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- suggestion_events: append-only training log. The client may insert rows and later record the
-- user's reaction (action, acted_at), but never rewrite scores/features or delete rows.
-- ---------------------------------------------------------------------------------------------

revoke update, delete on public.suggestion_events from authenticated;
grant update (action, acted_at) on public.suggestion_events to authenticated;

create policy "suggestion_events: read own" on public.suggestion_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "suggestion_events: insert own" on public.suggestion_events
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "suggestion_events: record action on own" on public.suggestion_events
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
