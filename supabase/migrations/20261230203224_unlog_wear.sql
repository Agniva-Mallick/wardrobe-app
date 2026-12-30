-- unlog_wear() (2026-12-31): undo a wear log ("Remove" in What you wore), for a "Wore it"
-- tapped by mistake or the wrong day picked in "Log what I wore".
--
-- One transaction, the mirror image of log_wear():
-- * the log goes (its wear_log_items cascade);
-- * each of its items: wear_count - 1 and wears_since_wash - 1 (never below 0), and
--   last_worn_on, if it was that day, falls back to the item's latest remaining log (or null);
-- * a suggestion marked "worn" that day with exactly these pieces goes back to "shown": a
--   mis-tap must not become a positive example for the future ranker.
--
-- Known limits:
-- * There is no wash history, so a wear logged BEFORE the item's last wash still lowers the
--   current wears_since_wash (by one, never below 0). Undo is meant for recent mistakes, where
--   that doesn't happen.
-- * last_worn_on is rebuilt from the remaining logs. In the app every date comes from a log,
--   so that's exact; demo closet items come with a made-up "last worn" and no logs, and after
--   an undo theirs is empty (seen in the browser check; demo items are throwaway).
--
-- SECURITY INVOKER: RLS decides what the caller can see, so another user's log id is
-- "unknown". Item rows are locked in id order first, like log_wear(), so an undo and a log
-- touching the same items can't deadlock or interleave their counter updates.

create function public.unlog_wear(p_wear_log_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_worn_on date;
  v_item_ids uuid[];
begin
  select wl.worn_on
  into v_worn_on
  from public.wear_logs wl
  where wl.id = p_wear_log_id;

  if not found then
    raise exception 'unlog_wear: unknown wear log' using errcode = 'P0002';
  end if;

  select coalesce(array_agg(wli.item_id order by wli.item_id), '{}')
  into v_item_ids
  from public.wear_log_items wli
  where wli.wear_log_id = p_wear_log_id;

  perform 1
  from public.items i
  where i.id = any (v_item_ids)
  order by i.id
  for update;

  delete from public.wear_logs wl where wl.id = p_wear_log_id;

  update public.items i
  set wear_count = greatest(i.wear_count - 1, 0),
      wears_since_wash = greatest(i.wears_since_wash - 1, 0),
      last_worn_on = case
        when i.last_worn_on is distinct from v_worn_on then i.last_worn_on
        else (
          select max(wl.worn_on)
          from public.wear_logs wl
          join public.wear_log_items wli on wli.wear_log_id = wl.id
          where wli.item_id = i.id
        )
      end
  where i.id = any (v_item_ids);

  -- Only rows whose pieces were all in this log: two outfits worn the same day may share
  -- shoes, and reverting the other one would be worse than missing an edge case.
  update public.suggestion_events se
  set action = 'shown',
      acted_at = null
  where se.action = 'worn'
    and se.target_date = v_worn_on
    and se.item_ids <@ v_item_ids;
end;
$$;

revoke execute on function public.unlog_wear(uuid) from public, anon;
grant execute on function public.unlog_wear(uuid) to authenticated;
