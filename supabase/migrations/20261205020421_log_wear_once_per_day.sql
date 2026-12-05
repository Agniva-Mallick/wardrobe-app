-- log_wear(): an item counts at most once per day.
--
-- A double tap on "Wore it" (or a retry after a flaky network) used to log the outfit twice:
-- wear_count +2 and the wash limit reached a wear early. Now items that already have a
-- wear_log_items row for the same worn_on are skipped.
--
-- The check alone isn't enough for a real double tap: the two requests run at the same time,
-- and neither sees the other's uncommitted rows. So the function first locks the item rows
-- (SELECT … FOR UPDATE). The second call waits until the first commits, and its "already
-- logged?" query (a new statement, so a fresh snapshot under READ COMMITTED) then sees them.
-- Locks are taken in id order so two calls with overlapping items can't deadlock.
--
-- Return value (same shape as before):
-- * wear_log_id: the new log, or null if every item was already logged for that day.
-- * due_for_wash: computed over ALL given items, so a repeated call returns the same answer
--   as the first one and the UI's "move to laundry?" prompt doesn't flicker.

create or replace function public.log_wear(
  p_item_ids uuid[],
  p_worn_on date,
  p_occasion text default null,
  p_outfit_id uuid default null,
  p_note text default null
)
returns table (wear_log_id uuid, due_for_wash uuid[])
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_item_ids uuid[];
  v_locked_ids uuid[];
  v_new_ids uuid[];
  v_log_id uuid;
begin
  select coalesce(array_agg(distinct x), '{}')
  into v_item_ids
  from unnest(p_item_ids) as t (x)
  where x is not null;

  if cardinality(v_item_ids) = 0 then
    raise exception 'log_wear: no items given' using errcode = '22023';
  end if;

  -- worn_on is the user's local date; allow "tomorrow" in UTC terms because IST runs ahead.
  if p_worn_on is null or p_worn_on > current_date + 1 then
    raise exception 'log_wear: invalid worn_on date' using errcode = '22023';
  end if;

  -- Lock the caller's items (RLS hides everyone else's, so those count as missing).
  select coalesce(array_agg(s.id), '{}')
  into v_locked_ids
  from (
    select i.id
    from public.items i
    where i.id = any (v_item_ids) and i.archived_at is null
    order by i.id
    for update
  ) as s;

  if cardinality(v_locked_ids) <> cardinality(v_item_ids) then
    raise exception 'log_wear: unknown or archived item' using errcode = '22023';
  end if;

  -- Only items not yet logged for this day.
  select coalesce(array_agg(t.x), '{}')
  into v_new_ids
  from unnest(v_item_ids) as t (x)
  where not exists (
    select 1
    from public.wear_log_items wli
    join public.wear_logs wl on wl.id = wli.wear_log_id
    where wli.item_id = t.x and wl.worn_on = p_worn_on
  );

  if cardinality(v_new_ids) > 0 then
    insert into public.wear_logs (outfit_id, worn_on, occasion, note)
    values (p_outfit_id, p_worn_on, p_occasion, p_note)
    returning id into v_log_id;

    insert into public.wear_log_items (wear_log_id, item_id)
    select v_log_id, x
    from unnest(v_new_ids) as t (x);

    update public.items i
    set wear_count = i.wear_count + 1,
        wears_since_wash = i.wears_since_wash + 1,
        -- greatest() ignores nulls; logging an older day never moves last_worn_on backwards.
        last_worn_on = greatest(i.last_worn_on, p_worn_on)
    where i.id = any (v_new_ids);
  end if;

  return query
  select
    v_log_id,
    coalesce(array_agg(i.id order by i.id) filter (where i.wears_since_wash >= i.wears_before_wash), '{}')
  from public.items i
  where i.id = any (v_item_ids);
end;
$$;

-- `create or replace` keeps the existing grants; restated so this file reads on its own.
revoke execute on function public.log_wear(uuid[], date, text, uuid, text) from public, anon;
grant execute on function public.log_wear(uuid[], date, text, uuid, text) to authenticated;
