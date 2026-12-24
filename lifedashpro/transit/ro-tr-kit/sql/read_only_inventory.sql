-- Read-only. Run in the confirmed NEW Transit project, not original production.
-- Discover the current schema and constraints before Claude writes a migration.
begin read only;
select current_database() as db, pg_size_pretty(pg_database_size(current_database())) as database_size;
select table_schema,table_name,column_name,data_type,is_nullable
from information_schema.columns
where table_schema='transit_data'
order by table_name,ordinal_position;
select n.nspname as schema_name,c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       pg_size_pretty(pg_total_relation_size(c.oid)) as total_size
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='transit_data' and c.relkind='r'
order by pg_total_relation_size(c.oid) desc;
select tc.table_name,tc.constraint_name,tc.constraint_type,kcu.column_name
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on tc.constraint_catalog=kcu.constraint_catalog and tc.constraint_schema=kcu.constraint_schema
  and tc.constraint_name=kcu.constraint_name and tc.table_name=kcu.table_name
where tc.table_schema='transit_data'
order by tc.table_name,tc.constraint_name,kcu.ordinal_position;
rollback;
