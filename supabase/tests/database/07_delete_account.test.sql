-- delete_account(): the caller deletes their own account and every row that belongs to it,
-- but only once their photos are gone (the app deletes those through the Storage API first).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- users and data ------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"full_name": "User A"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{"full_name": "User B"}');

-- Some of each kind of row, for both users (inserted as the test superuser, bypassing RLS).
insert into public.items (id, user_id, category, subcategory) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'top', 'kurta'),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'bottom', 'jeans'),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'top', 'shirt');

insert into public.outfits (id, user_id, source) values
  ('a1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'planned'),
  ('b1000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'manual');

insert into public.outfit_items (outfit_id, item_id, user_id, role) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', 'top'),
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001',
   '22222222-2222-2222-2222-222222222222', 'top');

insert into public.wear_logs (id, user_id, worn_on, outfit_id) values
  ('a2000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '2026-12-20',
   'a1000000-0000-0000-0000-000000000001'),
  ('b2000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '2026-12-20',
   null);

insert into public.wear_log_items (wear_log_id, item_id, user_id) values
  ('a2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111'),
  ('b2000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001',
   '22222222-2222-2222-2222-222222222222');

insert into public.planned_events (id, user_id, event_date, occasion, outfit_id) values
  ('a3000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '2027-01-10',
   'sangeet', 'a1000000-0000-0000-0000-000000000001');

insert into public.suggestion_events
  (id, user_id, request_id, source, engine_version, occasion, target_date, item_ids, score, rank)
values
  ('a4000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'a5000000-0000-0000-0000-000000000001', 'today', 'v1', 'college', '2026-12-20',
   array['a0000000-0000-0000-0000-000000000001']::uuid[], 0.8, 1),
  ('b4000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   'b5000000-0000-0000-0000-000000000001', 'today', 'v1', 'office', '2026-12-20',
   array['b0000000-0000-0000-0000-000000000001']::uuid[], 0.5, 1);

-- One photo each (a storage row is all the function looks at).
insert into storage.objects (bucket_id, name, owner) values
  ('closet', '11111111-1111-1111-1111-111111111111/a0000000-0000-0000-0000-000000000001-v1.webp',
   '11111111-1111-1111-1111-111111111111'),
  ('closet', '22222222-2222-2222-2222-222222222222/b0000000-0000-0000-0000-000000000001-v1.webp',
   '22222222-2222-2222-2222-222222222222');

-- privileges ----------------------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.delete_account()', 'execute'),
  'signed-in users can call delete_account()'
);
select ok(
  not has_function_privilege('anon', 'public.delete_account()', 'execute'),
  'anon cannot call delete_account()'
);
select is(
  (select prosecdef from pg_proc where oid = 'public.delete_account()'::regprocedure),
  true,
  'delete_account() runs as its owner (clients have no rights on auth.users)'
);

-- refuses while photos remain -----------------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select throws_ok(
  $$ select public.delete_account() $$,
  '55000',
  'delete_account: photos still stored',
  'refuses while the caller still has photos in storage'
);

reset role;
select is(
  (select count(*)::int from auth.users where id = '11111111-1111-1111-1111-111111111111'),
  1,
  'the refused call deleted nothing'
);

-- The app has now deleted A's files through the Storage API (simulated: storage only allows
-- direct deletes with this setting). B's photo is still there and must not block A.
set local storage.allow_delete_query = 'true';
delete from storage.objects where name like '11111111-1111-1111-1111-111111111111/%';

-- deletes once the photos are gone ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select lives_ok(
  $$ select public.delete_account() $$,
  'deletes the account once the caller''s photos are gone (another user''s photos don''t count)'
);

reset role;
select is(
  (select count(*)::int from auth.users where id = '11111111-1111-1111-1111-111111111111'),
  0,
  'the auth user is gone'
);
select is(
  (select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  0,
  'the profile is gone'
);
select is(
  (select
      (select count(*) from public.items where user_id = '11111111-1111-1111-1111-111111111111')
    + (select count(*) from public.outfits where user_id = '11111111-1111-1111-1111-111111111111')
    + (select count(*) from public.outfit_items where user_id = '11111111-1111-1111-1111-111111111111')
    + (select count(*) from public.wear_logs where user_id = '11111111-1111-1111-1111-111111111111')
    + (select count(*) from public.wear_log_items where user_id = '11111111-1111-1111-1111-111111111111')
    + (select count(*) from public.planned_events where user_id = '11111111-1111-1111-1111-111111111111')
    + (select count(*) from public.suggestion_events where user_id = '11111111-1111-1111-1111-111111111111')
  )::int,
  0,
  'every row of the deleted user is gone (items, outfits, wear logs, plans, suggestion events)'
);

select is(
  (select
      (select count(*) from public.profiles where id = '22222222-2222-2222-2222-222222222222')
    + (select count(*) from public.items where user_id = '22222222-2222-2222-2222-222222222222')
    + (select count(*) from public.outfits where user_id = '22222222-2222-2222-2222-222222222222')
    + (select count(*) from public.outfit_items where user_id = '22222222-2222-2222-2222-222222222222')
    + (select count(*) from public.wear_logs where user_id = '22222222-2222-2222-2222-222222222222')
    + (select count(*) from public.wear_log_items where user_id = '22222222-2222-2222-2222-222222222222')
    + (select count(*) from public.suggestion_events where user_id = '22222222-2222-2222-2222-222222222222')
  )::int,
  7,
  'the other user''s rows are untouched'
);
select is(
  (select count(*)::int from storage.objects
   where name like '22222222-2222-2222-2222-222222222222/%'),
  1,
  'the other user''s photo is untouched'
);

-- refuses without a signed-in user ------------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '';

select throws_ok(
  $$ select public.delete_account() $$,
  '42501',
  'delete_account: not signed in',
  'refuses when there is no signed-in user'
);

reset role;
select is(
  (select count(*)::int from auth.users where id = '22222222-2222-2222-2222-222222222222'),
  1,
  'a call without a user deletes nobody'
);

select * from finish();
rollback;
