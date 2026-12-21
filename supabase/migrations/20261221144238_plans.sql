-- Plans (slice 7): an outfit saved for a future event.
--
-- A plan is three rows: the outfit, its pieces (outfit_items) and the event (planned_events).
-- Saving them as three client requests could leave an outfit without its event if the
-- network drops halfway, so save_plan() writes all three in one transaction.
--
-- Both functions are SECURITY INVOKER: they run as the caller, so RLS and the composite
-- foreign keys still decide what they can touch (another user's item can't be planned: it is
-- invisible, so it counts as unknown).

create function public.save_plan(
  p_event_date date,
  p_occasion text,
  p_item_ids uuid[],
  p_title text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item_ids uuid[];
  v_found integer;
  v_outfit_id uuid;
  v_event_id uuid;
begin
  select coalesce(array_agg(distinct x), '{}')
  into v_item_ids
  from unnest(p_item_ids) as t (x)
  where x is not null;

  if cardinality(v_item_ids) = 0 then
    raise exception 'save_plan: no items given' using errcode = '22023';
  end if;

  -- The event date is the user's local date; IST runs ahead of UTC, so "today" there can be
  -- yesterday here. Anything older is a mistake.
  if p_event_date is null or p_event_date < current_date - 1 then
    raise exception 'save_plan: invalid event date' using errcode = '22023';
  end if;

  select count(*)
  into v_found
  from public.items i
  where i.id = any (v_item_ids) and i.archived_at is null;

  if v_found <> cardinality(v_item_ids) then
    raise exception 'save_plan: unknown or archived item' using errcode = '22023';
  end if;

  insert into public.outfits (source, occasion)
  values ('planned', p_occasion)
  returning id into v_outfit_id;

  -- Each piece's role is its slot, taken from the item itself (the client can't mislabel it).
  insert into public.outfit_items (outfit_id, item_id, role)
  select v_outfit_id, i.id, i.category
  from public.items i
  where i.id = any (v_item_ids);

  insert into public.planned_events (event_date, occasion, title, outfit_id)
  values (p_event_date, p_occasion, nullif(btrim(p_title), ''), v_outfit_id)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

-- Deletes a plan and its outfit. An outfit that was actually worn (a wear log points at it)
-- is kept, so the wear history still knows what was worn together.
create function public.delete_plan(p_event_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_outfit_id uuid;
begin
  delete from public.planned_events pe
  where pe.id = p_event_id
  returning pe.outfit_id into v_outfit_id;

  if not found then
    raise exception 'delete_plan: unknown plan' using errcode = 'P0002';
  end if;

  if v_outfit_id is not null then
    delete from public.outfits o
    where o.id = v_outfit_id
      and not exists (select 1 from public.wear_logs wl where wl.outfit_id = v_outfit_id)
      and not exists (select 1 from public.planned_events pe where pe.outfit_id = v_outfit_id);
  end if;
end;
$$;

revoke execute on function public.save_plan(date, text, uuid[], text) from public, anon;
grant execute on function public.save_plan(date, text, uuid[], text) to authenticated;
revoke execute on function public.delete_plan(uuid) from public, anon;
grant execute on function public.delete_plan(uuid) to authenticated;
