-- Ryuk Creates · security check. Read-only: it changes nothing.
-- Run in Supabase → SQL Editor. Every row it returns is a problem to fix;
-- "Success. No rows returned" means all clear.
select 'Table without row-level security (anyone with the public key can read/write it)' as problem,
       c.relname as name
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'Table the public (anon) role can change directly', table_name
  from information_schema.role_table_grants
 where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE')
   and table_name in (select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public' and not c.relrowsecurity)
union all
select 'Server-only function callable from the browser', p.proname
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like 'svc\_%'
   and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'Policy lets logged-in users UPDATE wallets (balance could be edited)', polname
  from pg_policy pol join pg_class c on c.oid = pol.polrelid
 where c.relname in ('wallets','wallet_transactions','cashfree_orders','auto_collage_sessions','export_sessions')
   and pol.polcmd in ('w','a','d','*');
