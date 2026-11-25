-- RLS isolation: user B must not read, change or link to anything owned by user A.
-- A's data is inserted as the test superuser (bypassing RLS); assertions then run as B.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- users ----------------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"full_name": "User A"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{"full_name": "User B"}');

-- A's data (ids starting with a…) --------------------------------------------------------------
insert into public.items (id, user_id, category, subcategory) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'top', 'kurta'),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'bottom', 'churidar');

insert into public.outfits (id, user_id, source) values
  ('a1000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'manual');

insert into public.outfit_items (outfit_id, item_id, user_id, role) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', 'top');

insert into public.wear_logs (id, user_id, worn_on) values
  ('a2000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '2026-11-20');

insert into public.wear_log_items (wear_log_id, item_id, user_id) values
  ('a2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111');

insert into public.planned_events (id, user_id, event_date, occasion) values
  ('a3000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-12-05', 'sangeet');

insert into public.suggestion_events
  (id, user_id, request_id, source, engine_version, occasion, target_date, item_ids, score, rank)
values
  ('a4000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'a5000000-0000-0000-0000-000000000001', 'today', 'v1', 'college', '2026-11-26',
   array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002']::uuid[],
   0.8, 1);

-- B's own data (ids starting with b…) ----------------------------------------------------------
insert into public.items (id, user_id, category, subcategory) values
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'top', 'shirt');

insert into public.outfits (id, user_id, source) values
  ('b1000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'manual');

insert into public.wear_logs (id, user_id, worn_on) values
  ('b2000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '2026-11-24');

insert into public.suggestion_events
  (id, user_id, request_id, source, engine_version, occasion, target_date, item_ids, score, rank)
values
  ('b4000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   'b5000000-0000-0000-0000-000000000001', 'today', 'v1', 'office', '2026-11-26',
   array['b0000000-0000-0000-0000-000000000001']::uuid[], 0.5, 1);

-- ============================================================================================
-- As user B
-- ============================================================================================
set local role authenticated;
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

-- reads ----------------------------------------------------------------------------------------
select is((select count(*)::int from public.profiles), 1, 'B sees only their own profile');
select is((select count(*)::int from public.items), 1, 'B sees only their own item');
select is((select count(*)::int from public.outfits), 1, 'B sees only their own outfit');
select is((select count(*)::int from public.outfit_items), 0, 'B cannot see A''s outfit items');
select is((select count(*)::int from public.wear_logs), 1, 'B sees only their own wear log');
select is((select count(*)::int from public.wear_log_items), 0, 'B cannot see A''s wear log items');
select is((select count(*)::int from public.planned_events), 0, 'B cannot see A''s planned events');
select is((select count(*)::int from public.suggestion_events), 1, 'B sees only their own suggestions');

-- writes that must fail ------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.items (user_id, category, subcategory)
     values ('11111111-1111-1111-1111-111111111111', 'top', 'shirt') $$,
  '42501', null,
  'B cannot create an item owned by A'
);

select throws_ok(
  $$ insert into public.outfit_items (outfit_id, item_id, role)
     values ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'top') $$,
  '23503', null,
  'B cannot put A''s item into B''s outfit'
);

select throws_ok(
  $$ insert into public.outfit_items (outfit_id, item_id, role)
     values ('a1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'top') $$,
  '23503', null,
  'B cannot add items to A''s outfit'
);

select throws_ok(
  $$ insert into public.wear_log_items (wear_log_id, item_id)
     values ('b2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001') $$,
  '23503', null,
  'B cannot log A''s item as worn'
);

select throws_ok(
  $$ insert into public.planned_events (event_date, occasion, outfit_id)
     values ('2026-12-01', 'party', 'a1000000-0000-0000-0000-000000000001') $$,
  '23503', null,
  'B cannot plan an event with A''s outfit'
);

select throws_ok(
  $$ update public.items set user_id = '11111111-1111-1111-1111-111111111111'
     where id = 'b0000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'B cannot hand their item over to A'
);

select throws_ok(
  $$ update public.suggestion_events set score = 1
     where id = 'b4000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'suggestion scores cannot be rewritten (only action/acted_at are updatable)'
);

select throws_ok(
  $$ delete from public.suggestion_events where id = 'b4000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'suggestion events cannot be deleted by clients'
);

select throws_ok(
  $$ insert into public.profiles (id) values ('22222222-2222-2222-2222-222222222222') $$,
  '42501', null,
  'clients cannot insert profiles (the sign-up trigger does)'
);

-- writes that must succeed ---------------------------------------------------------------------
select lives_ok(
  $$ insert into public.items (category, subcategory) values ('footwear', 'sneakers') $$,
  'B can add their own item (user_id filled from the session)'
);

-- writes that must silently affect nothing (RLS hides A's rows) --------------------------------
update public.items set name = 'hacked' where id = 'a0000000-0000-0000-0000-000000000001';
delete from public.items where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set display_name = 'hacked' where id = '11111111-1111-1111-1111-111111111111';
delete from public.planned_events where id = 'a3000000-0000-0000-0000-000000000001';
update public.suggestion_events set action = 'liked'
  where id = 'a4000000-0000-0000-0000-000000000001';
delete from public.wear_logs where id = 'a2000000-0000-0000-0000-000000000001';

-- ============================================================================================
-- Signed out
-- ============================================================================================
set local role anon;

select throws_ok(
  $$ select * from public.items $$,
  '42501', null,
  'signed-out requests cannot read items at all'
);

-- ============================================================================================
-- Back to superuser: A's data is untouched
-- ============================================================================================
reset role;

select is(
  (select name from public.items where id = 'a0000000-0000-0000-0000-000000000001'),
  null,
  'A''s item was not renamed by B'
);
select ok(
  exists (select 1 from public.items where id = 'a0000000-0000-0000-0000-000000000002'),
  'A''s item was not deleted by B'
);
select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'User A',
  'A''s profile was not changed by B'
);
select ok(
  exists (select 1 from public.planned_events where id = 'a3000000-0000-0000-0000-000000000001'),
  'A''s planned event was not deleted by B'
);
select is(
  (select action from public.suggestion_events where id = 'a4000000-0000-0000-0000-000000000001'),
  'shown',
  'A''s suggestion was not changed by B'
);
select ok(
  exists (select 1 from public.wear_logs where id = 'a2000000-0000-0000-0000-000000000001'),
  'A''s wear log was not deleted by B'
);

select * from finish();
rollback;
