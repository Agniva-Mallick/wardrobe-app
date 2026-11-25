-- log_wear(): record that a set of items was worn on a day, in one transaction.
--
-- Called by "Wore it" (slice 6) and "Log what I wore". SECURITY INVOKER (the default), so it runs
-- with the caller's permissions and RLS applies: another user's item ids are simply "not found".
-- Returns the new wear log id and the items that have now reached their wash limit, so the UI
-- can ask "move to laundry?".

create function public.log_wear(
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
  v_found integer;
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

  select count(*)
  into v_found
  from public.items i
  where i.id = any (v_item_ids) and i.archived_at is null;

  if v_found <> cardinality(v_item_ids) then
    raise exception 'log_wear: unknown or archived item' using errcode = '22023';
  end if;

  insert into public.wear_logs (outfit_id, worn_on, occasion, note)
  values (p_outfit_id, p_worn_on, p_occasion, p_note)
  returning id into v_log_id;

  insert into public.wear_log_items (wear_log_id, item_id)
  select v_log_id, x
  from unnest(v_item_ids) as t (x);

  update public.items i
  set wear_count = i.wear_count + 1,
      wears_since_wash = i.wears_since_wash + 1,
      -- greatest() ignores nulls; logging an older day never moves last_worn_on backwards.
      last_worn_on = greatest(i.last_worn_on, p_worn_on)
  where i.id = any (v_item_ids);

  return query
  select
    v_log_id,
    coalesce(array_agg(i.id order by i.id) filter (where i.wears_since_wash >= i.wears_before_wash), '{}')
  from public.items i
  where i.id = any (v_item_ids);
end;
$$;

revoke execute on function public.log_wear(uuid[], date, text, uuid, text) from public, anon;
grant execute on function public.log_wear(uuid[], date, text, uuid, text) to authenticated;
