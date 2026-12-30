-- Delete account (2026-12-31): a signed-in user deletes their own account and everything in it.
--
-- Every public table references auth.users with ON DELETE CASCADE (profiles, items, outfits,
-- wear logs, plans, suggestion_events; child tables cascade from those), so deleting the
-- auth.users row removes all of the user's rows in one statement.
--
-- Photos are the exception: storage.objects has no foreign key to the user, and Storage
-- refuses direct SQL deletes ("Use the Storage API instead"; the files themselves live outside
-- the database). So the app deletes the files through the Storage API FIRST, and this function
-- refuses to run while any of the user's photos remain. A bug or a dropped connection in the
-- app therefore can't leave orphaned photos behind an account that no longer exists.
--
-- SECURITY DEFINER because only the table owner side may delete from auth.users (the signed-in
-- role has no privileges in the auth schema, and must not get any). It takes no arguments and
-- only ever deletes auth.uid(), so a caller can't aim it at someone else. search_path is pinned
-- so it can't be tricked into resolving a malicious object. This replaces the Edge Function +
-- service role key the plan sketched: no secret key anywhere, and the local stack (which runs
-- without the Edge runtime) can test it.

create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'delete_account: not signed in' using errcode = '42501';
  end if;

  if exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'closet' and (storage.foldername(o.name))[1] = v_user_id::text
  ) then
    raise exception 'delete_account: photos still stored' using errcode = '55000';
  end if;

  delete from auth.users u where u.id = v_user_id;
end;
$$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
