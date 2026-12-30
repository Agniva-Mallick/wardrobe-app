-- unlog_wear(): undoing a wear log puts the counters back, and only the caller's own logs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"full_name": "User A"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local', '{"full_name": "User B"}');

insert into public.items (id, user_id, category, subcategory) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'top', 'kurta'),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'bottom', 'jeans'),
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'footwear', 'sneakers');

select ok(
  has_function_privilege('authenticated', 'public.unlog_wear(uuid)', 'execute'),
  'signed-in users can call unlog_wear()'
);
select ok(
  not has_function_privilege('anon', 'public.unlog_wear(uuid)', 'execute'),
  'anon cannot call unlog_wear()'
);

-- A wears all three on day 1, the kurta again on day 3 (through log_wear, like the app).
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select lives_ok(
  $$ select public.log_wear(
       array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
             'a0000000-0000-0000-0000-000000000003']::uuid[], '2026-12-20', 'college') $$,
  'setup: day 1 logged'
);
select lives_ok(
  $$ select public.log_wear(array['a0000000-0000-0000-0000-000000000001']::uuid[], '2026-12-22',
       'college') $$,
  'setup: day 3 logged'
);

reset role;
create temp table logs as
select
  (select id from public.wear_logs where worn_on = '2026-12-20') as day1,
  (select id from public.wear_logs where worn_on = '2026-12-22') as day3;
grant select on logs to authenticated;

-- The outfit suggested on day 1 was marked "worn"; another "worn" row that day shares the
-- kurta but has a piece that wasn't in the log.
insert into public.suggestion_events
  (id, user_id, request_id, source, engine_version, occasion, target_date, item_ids, score, rank,
   action, acted_at)
values
  ('a4000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'a5000000-0000-0000-0000-000000000001', 'today', 'v1', 'college', '2026-12-20',
   array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
         'a0000000-0000-0000-0000-000000000003']::uuid[], 0.8, 1, 'worn', now()),
  ('a4000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
   'a5000000-0000-0000-0000-000000000002', 'today', 'v1', 'college', '2026-12-20',
   array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000009']::uuid[],
   0.7, 1, 'worn', now());

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select results_eq(
  $$ select wear_count, last_worn_on from public.items
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  $$ values (2, '2026-12-22'::date) $$,
  'setup: the kurta was worn twice, last on day 3'
);

-- Undo day 3: the kurta falls back to day 1.
select lives_ok(
  format('select public.unlog_wear(%L)', (select day3 from logs)),
  'A can undo their own wear log'
);
select results_eq(
  $$ select wear_count, wears_since_wash::int, last_worn_on from public.items
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  $$ values (1, 1, '2026-12-20'::date) $$,
  'undoing the later wear: count - 1, last worn falls back to the earlier day'
);
select results_eq(
  $$ select wear_count, last_worn_on from public.items
     where id = 'a0000000-0000-0000-0000-000000000002' $$,
  $$ values (1, '2026-12-20'::date) $$,
  'items that weren''t in that log are untouched'
);
select is(
  (select count(*)::int from public.wear_logs where id = (select day3 from logs)),
  0,
  'the log is gone'
);

-- B can't see A's log, so for B it doesn't exist.
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select throws_ok(
  format('select public.unlog_wear(%L)', (select day1 from logs)),
  'P0002',
  'unlog_wear: unknown wear log',
  'another user''s wear log is unknown'
);

set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select is(
  (select count(*)::int from public.wear_logs where id = (select day1 from logs)),
  1,
  '... and is still there'
);

-- Undo day 1: back to never worn.
select lives_ok(
  format('select public.unlog_wear(%L)', (select day1 from logs)),
  'A undoes the first wear too'
);
select results_eq(
  $$ select wear_count, wears_since_wash::int, last_worn_on from public.items
     where user_id = '11111111-1111-1111-1111-111111111111' order by id $$,
  $$ values (0, 0, null::date), (0, 0, null::date), (0, 0, null::date) $$,
  'with no logs left the items are never worn again'
);
select is(
  (select count(*)::int from public.wear_log_items
   where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'the log''s pieces went with it'
);
select results_eq(
  $$ select action, acted_at from public.suggestion_events
     where id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('shown'::text, null::timestamptz) $$,
  'the suggestion worn with exactly those pieces is "shown" again'
);
select is(
  (select action from public.suggestion_events where id = 'a4000000-0000-0000-0000-000000000002'),
  'worn',
  'a suggestion with a piece outside the log keeps "worn"'
);

select throws_ok(
  format('select public.unlog_wear(%L)', (select day1 from logs)),
  'P0002',
  'unlog_wear: unknown wear log',
  'undoing the same log twice is refused, not counted twice'
);
select is(
  (select wear_count from public.items where id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'counts never go below zero'
);

select * from finish();
rollback;
