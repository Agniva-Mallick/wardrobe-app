-- Storage policies for the private `closet` bucket: you can only touch "{your user id}/…".
-- (Deletes go through the Storage API in the app, so they aren't exercised here with raw SQL.)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

-- ============================================================================================
-- As A
-- ============================================================================================
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('closet', '11111111-1111-1111-1111-111111111111/item-1.webp') $$,
  'A can upload into their own folder'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('closet', '22222222-2222-2222-2222-222222222222/evil.webp') $$,
  '42501', null,
  'A cannot upload into B''s folder'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('closet', 'loose-file.webp') $$,
  '42501', null,
  'uploads outside any user folder are rejected'
);

-- ============================================================================================
-- As B
-- ============================================================================================
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select is(
  (select count(*)::int from storage.objects where bucket_id = 'closet'),
  0,
  'B cannot see A''s photos'
);

select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('closet', '22222222-2222-2222-2222-222222222222/item-9.webp') $$,
  'B can upload into their own folder'
);

-- ============================================================================================
-- Signed out
-- ============================================================================================
set local role anon;

select is(
  (select count(*)::int from storage.objects where bucket_id = 'closet'),
  0,
  'signed-out requests see no photos'
);

select * from finish();
rollback;
