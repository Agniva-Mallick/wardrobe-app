-- Schema-wide security checks. These are generic on purpose: a table or function added in a later
-- slice without RLS / with a mutable search_path fails here even if nobody wrote a test for it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select is_empty(
  $$ select c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every table in public has row level security enabled'
);

select is_empty(
  $$ select c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and not exists (
         select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
       ) $$,
  'every table in public has at least one policy'
);

select is_empty(
  $$ select c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and (has_table_privilege('anon', c.oid, 'select')
         or has_table_privilege('anon', c.oid, 'insert')
         or has_table_privilege('anon', c.oid, 'update')
         or has_table_privilege('anon', c.oid, 'delete')) $$,
  'signed-out (anon) role has no privileges on any public table'
);

select is_empty(
  $$ select p.proname
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and not exists (
         select 1 from unnest(coalesce(p.proconfig, '{}')) as cfg where cfg like 'search_path=%'
       ) $$,
  'every function in public pins its search_path'
);

select is(
  (select public from storage.buckets where id = 'closet'),
  false,
  'closet bucket is private'
);

select is(
  (select allowed_mime_types from storage.buckets where id = 'closet'),
  array['image/webp', 'image/jpeg'],
  'closet bucket only accepts WebP and JPEG'
);

select ok(
  not has_function_privilege('anon', 'public.log_wear(uuid[], date, text, uuid, text)', 'execute'),
  'anon cannot call log_wear()'
);

-- Generic, so a function added later is covered too. Trigger functions can't be called
-- directly anyway ("can only be called as triggers").
select is_empty(
  $$ select p.proname from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prorettype <> 'trigger'::regtype
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon cannot call any function in public'
);

select ok(
  not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'),
  'clients cannot call the sign-up trigger function directly'
);

-- Sign-up trigger creates the profile with the Google display name.
insert into auth.users (id, email, raw_user_meta_data)
values ('11111111-1111-1111-1111-111111111111', 'a@test.local', '{"full_name": "  Asha Roy  "}');

select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Asha Roy',
  'sign-up creates a profile with the trimmed Google name'
);

select is(
  (select default_occasion from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'college',
  'new profiles default to the college occasion'
);

select * from finish();
rollback;
