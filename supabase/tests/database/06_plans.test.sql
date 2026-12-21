-- save_plan() / delete_plan(): one transaction, roles from the items, RLS still applies.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

insert into public.items (id, user_id, category, subcategory, archived_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'one_piece', 'saree', null),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'footwear', 'heels', null),
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'top', 'kurta', now()),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'accessory', 'jewellery', null);

-- ============================================================================================
-- As A
-- ============================================================================================
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

create temp table saved on commit drop as
select public.save_plan(
  current_date + 5, 'sangeet',
  array['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
        'a0000000-0000-0000-0000-000000000002']::uuid[],
  '  Riya''s sangeet  ') as id;

select is((select count(*)::int from public.planned_events), 1, 'save_plan creates the event');
select results_eq(
  $$ select event_date, occasion, title from public.planned_events $$,
  $$ values (current_date + 5, 'sangeet'::text, 'Riya''s sangeet'::text) $$,
  'with its date, occasion and trimmed title'
);
select is(
  (select id from public.planned_events), (select id from saved), 'and returns its id'
);
select results_eq(
  $$ select o.source, o.occasion from public.outfits o
     join public.planned_events pe on pe.outfit_id = o.id $$,
  $$ values ('planned'::text, 'sangeet'::text) $$,
  'the outfit is linked, marked as planned'
);
select results_eq(
  $$ select item_id, role from public.outfit_items order by role $$,
  $$ values ('a0000000-0000-0000-0000-000000000002'::uuid, 'footwear'::text),
            ('a0000000-0000-0000-0000-000000000001'::uuid, 'one_piece'::text) $$,
  'each piece once, with its slot as the role (duplicates ignored)'
);

select throws_ok(
  $$ select public.save_plan(current_date + 1, 'party', '{}'::uuid[]) $$,
  '22023', 'save_plan: no items given', 'an empty outfit is refused'
);
select throws_ok(
  $$ select public.save_plan(current_date - 3, 'party',
       array['a0000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '22023', 'save_plan: invalid event date', 'a date in the past is refused'
);
select throws_ok(
  $$ select public.save_plan(current_date + 1, 'party',
       array['a0000000-0000-0000-0000-000000000003']::uuid[]) $$,
  '22023', 'save_plan: unknown or archived item', 'an archived item is refused'
);
select throws_ok(
  $$ select public.save_plan(current_date + 1, 'party',
       array['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '22023', 'save_plan: unknown or archived item', 'another user''s item is refused'
);
select is(
  (select count(*)::int from public.outfits), 1,
  'a refused plan leaves no outfit behind (one transaction)'
);

-- Delete: the event and its unworn outfit go; the items stay.
select lives_ok(
  $$ select public.delete_plan((select id from saved)) $$, 'delete_plan works'
);
select is((select count(*)::int from public.planned_events), 0, 'the event is gone');
select is((select count(*)::int from public.outfits), 0, 'and its outfit (with its pieces)');
select is((select count(*)::int from public.items where archived_at is null), 2, 'the items stay');
select throws_ok(
  $$ select public.delete_plan('c0000000-0000-0000-0000-000000000001') $$,
  'P0002', 'delete_plan: unknown plan', 'deleting an unknown plan fails'
);

-- A worn plan keeps its outfit (the wear log points at it).
create temp table worn on commit drop as
select public.save_plan(current_date, 'office',
  array['a0000000-0000-0000-0000-000000000002']::uuid[]) as id;
do $$
begin
  perform public.log_wear(
    array['a0000000-0000-0000-0000-000000000002']::uuid[], current_date, 'office',
    (select outfit_id from public.planned_events where id = (select id from worn)));
  perform public.delete_plan((select id from worn));
end
$$;
select is(
  (select count(*)::int from public.outfits), 1, 'an outfit that was worn is kept'
);

-- A plan of A's for B to aim at.
create temp table kept on commit drop as
select public.save_plan(current_date + 2, 'party',
  array['a0000000-0000-0000-0000-000000000001']::uuid[]) as id;

-- ============================================================================================
-- As B: can't see or delete A's plans
-- ============================================================================================
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select throws_ok(
  $$ select public.delete_plan((select id from kept)) $$,
  'P0002', 'delete_plan: unknown plan', 'B cannot delete A''s plan (it is invisible)'
);

select * from finish();
rollback;
