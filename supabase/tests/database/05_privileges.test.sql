-- Exact privileges of the signed-in role (see 20261205020418_explicit_grants.sql). RLS decides
-- WHICH rows a user can touch; these grants decide WHAT they may do at all. table_privs_are()
-- fails on a missing privilege and on an extra one (e.g. TRUNCATE, which ignores RLS).
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

select table_privs_are(
  'public', 'profiles', 'authenticated', array['SELECT', 'UPDATE'],
  'profiles: read and update only (the sign-up trigger creates them)'
);

select table_privs_are(
  'public', 'items', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'items: full CRUD'
);
select table_privs_are(
  'public', 'outfits', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'outfits: full CRUD'
);
select table_privs_are(
  'public', 'outfit_items', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'outfit_items: full CRUD'
);
select table_privs_are(
  'public', 'wear_logs', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'wear_logs: full CRUD'
);
select table_privs_are(
  'public', 'planned_events', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'planned_events: full CRUD'
);

select table_privs_are(
  'public', 'wear_log_items', 'authenticated', array['SELECT', 'INSERT', 'DELETE'],
  'wear_log_items: no update'
);

select table_privs_are(
  'public', 'suggestion_events', 'authenticated', array['SELECT', 'INSERT'],
  'suggestion_events: no table-wide update, no delete'
);
select column_privs_are(
  'public', 'suggestion_events', 'action', 'authenticated', array['SELECT', 'INSERT', 'UPDATE'],
  'suggestion_events.action can be updated (the user''s reaction)'
);
select column_privs_are(
  'public', 'suggestion_events', 'acted_at', 'authenticated', array['SELECT', 'INSERT', 'UPDATE'],
  'suggestion_events.acted_at can be updated'
);
select column_privs_are(
  'public', 'suggestion_events', 'score', 'authenticated', array['SELECT', 'INSERT'],
  'suggestion_events.score cannot be updated'
);

-- Generic, so a table added in a later slice fails here until it gets its own revoke + grant
-- block: the platform default would otherwise hand clients TRUNCATE/REFERENCES/TRIGGER too.
select is_empty(
  $$ select r.rolname || ' on ' || c.relname
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     cross join (values ('anon'::name), ('authenticated'::name)) as r (rolname)
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and (has_table_privilege(r.rolname, c.oid, 'TRUNCATE')
         or has_table_privilege(r.rolname, c.oid, 'REFERENCES')
         or has_table_privilege(r.rolname, c.oid, 'TRIGGER')) $$,
  'no client role has TRUNCATE, REFERENCES or TRIGGER on any public table'
);

select ok(
  has_function_privilege('authenticated', 'public.log_wear(uuid[], date, text, uuid, text)', 'execute'),
  'signed-in users can call log_wear()'
);

select ok(
  has_function_privilege('authenticated', 'public.save_plan(date, text, uuid[], text)', 'execute'),
  'signed-in users can call save_plan()'
);

select ok(
  has_function_privilege('authenticated', 'public.delete_plan(uuid)', 'execute'),
  'signed-in users can call delete_plan()'
);

select * from finish();
rollback;
