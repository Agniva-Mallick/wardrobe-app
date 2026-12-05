-- log_wear(): counters, wash limits, once-per-day, and that it respects RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

-- A: a shirt (wash after 1 wear), jeans (after 4), an archived kurta and a dupatta (after 5).
insert into public.items (id, user_id, category, subcategory, wears_before_wash, archived_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'top', 'shirt', 1, null),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'bottom', 'jeans', 4, null),
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'top', 'kurta', 1, now()),
  ('a0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'accessory', 'dupatta', 5, null);

-- ============================================================================================
-- As A
-- ============================================================================================
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select is(
  (select due_for_wash from public.log_wear(
     array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002']::uuid[],
     '2026-11-24', 'college')),
  array['a0000000-0000-0000-0000-000000000001']::uuid[],
  'after one wear only the shirt (limit 1) is due for a wash'
);

select is(
  (select wear_count from public.items where id = 'a0000000-0000-0000-0000-000000000001'),
  1, 'wear_count goes up'
);
select is(
  (select wears_since_wash::int from public.items where id = 'a0000000-0000-0000-0000-000000000002'),
  1, 'wears_since_wash goes up'
);
select is(
  (select last_worn_on from public.items where id = 'a0000000-0000-0000-0000-000000000001'),
  '2026-11-24'::date, 'last_worn_on is set to the wear date'
);
select is((select count(*)::int from public.wear_logs), 1, 'one wear log is created');
select is((select count(*)::int from public.wear_log_items), 2, 'with one row per item');

-- Double tap: the same items for the same day again. ---------------------------------------
select results_eq(
  $$ select wear_log_id, due_for_wash from public.log_wear(
       array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002']::uuid[],
       '2026-11-24', 'college') $$,
  $$ values (null::uuid, array['a0000000-0000-0000-0000-000000000001']::uuid[]) $$,
  'a repeated call creates no log (null id) and returns the same wash list'
);
select is(
  (select wear_count from public.items where id = 'a0000000-0000-0000-0000-000000000001'),
  1, 'a double tap does not count the wear twice'
);
select is((select count(*)::int from public.wear_logs), 1, 'a double tap adds no wear log');

-- Partly new: the shirt is already logged today, the dupatta isn't. -------------------------
select lives_ok(
  $$ select public.log_wear(
       array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004']::uuid[],
       '2026-11-24') $$,
  'logging a mix of logged and new items works'
);
select is(
  (select wear_count from public.items where id = 'a0000000-0000-0000-0000-000000000004'),
  1, 'the new item is logged'
);
select is(
  (select count(*)::int from public.wear_log_items
   where item_id = 'a0000000-0000-0000-0000-000000000001'),
  1, 'the already-logged item is skipped'
);

-- Another day counts. Logging an older day ("what I wore last week") never moves
-- last_worn_on backwards. -----------------------------------------------------------------
select lives_ok(
  $$ select public.log_wear(array['a0000000-0000-0000-0000-000000000002']::uuid[], '2026-11-20') $$,
  'logging an earlier date works'
);
select is(
  (select wears_since_wash::int from public.items where id = 'a0000000-0000-0000-0000-000000000002'),
  2, 'a different day counts as another wear'
);
select is(
  (select last_worn_on from public.items where id = 'a0000000-0000-0000-0000-000000000002'),
  '2026-11-24'::date, 'last_worn_on keeps the most recent date'
);

select throws_ok(
  $$ select public.log_wear(array['a0000000-0000-0000-0000-000000000003']::uuid[], '2026-11-24') $$,
  '22023', null, 'archived items cannot be logged'
);
select throws_ok(
  $$ select public.log_wear(array[]::uuid[], '2026-11-24') $$,
  '22023', null, 'an empty item list is rejected'
);

-- ============================================================================================
-- As B: A's items are invisible, so they count as unknown.
-- ============================================================================================
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select throws_ok(
  $$ select public.log_wear(array['a0000000-0000-0000-0000-000000000001']::uuid[], '2026-11-25') $$,
  '22023', null, 'B cannot log A''s items'
);

-- ============================================================================================
-- Signed out
-- ============================================================================================
set local role anon;

select throws_ok(
  $$ select public.log_wear(array['a0000000-0000-0000-0000-000000000001']::uuid[], '2026-11-25') $$,
  '42501', null, 'signed-out requests cannot call log_wear'
);

reset role;

select is(
  (select wear_count from public.items where id = 'a0000000-0000-0000-0000-000000000001'),
  1, 'failed calls by B and anon changed nothing'
);

select * from finish();
rollback;
