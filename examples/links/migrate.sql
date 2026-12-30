\set ON_ERROR_STOP on
begin;
select pg_advisory_xact_lock(7384262);
create table if not exists migration (version integer primary key);
select not exists(select 1 from migration where version = 1) as apply \gset
\if :apply
\ir migrations/001-library.sql
insert into migration values(1);
\endif
select not exists(select 1 from migration where version = 2) as apply \gset
\if :apply
\ir migrations/002-indexes.sql
insert into migration values(2);
\endif
commit;
