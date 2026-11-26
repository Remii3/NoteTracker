begin;
create function pg_temp.assert_true(ok boolean, message text) returns void
language plpgsql as $$ begin
  if ok is distinct from true then raise exception 'Assertion failed: %', message; end if;
end; $$;

insert into auth.users(id) values
  ('20000000-0000-4000-8000-000000000000'),
  ('30000000-0000-4000-8000-000000000000');
insert into public.modules(id,user_id,name,position)
select ('20000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
  '20000000-0000-4000-8000-000000000000', 'Module ' || n, n * 1000
from generate_series(1,4) n;
insert into public.modules(id,user_id,name,position) values
  ('30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000000','Other user',1000);

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000000',true);
select public.record_module_visit('20000000-0000-4000-8000-000000000001');
select public.record_module_visit('20000000-0000-4000-8000-000000000002');
select public.record_module_visit('20000000-0000-4000-8000-000000000003');
select public.record_module_visit('20000000-0000-4000-8000-000000000004');
select pg_temp.assert_true((select count(*) = 3 from public.module_visits), 'Only three visits retained');
select pg_temp.assert_true(not exists(select 1 from public.module_visits
  where module_id = '20000000-0000-4000-8000-000000000001'), 'Oldest visit removed');
select public.record_module_visit('20000000-0000-4000-8000-000000000002');
select pg_temp.assert_true((select id = '20000000-0000-4000-8000-000000000002'
  from public.get_recent_modules() limit 1), 'Revisit moves module to first place');
do $$ begin
  perform public.record_module_visit('30000000-0000-4000-8000-000000000001');
  raise exception 'Foreign module accepted';
exception when insufficient_privilege then null;
end; $$;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000000',true);
select pg_temp.assert_true((select count(*) = 0 from public.module_visits), 'RLS isolates visits');
select pg_temp.assert_true((select count(*) = 0 from public.get_recent_modules()), 'RPC isolates visits');
reset role;
update public.modules set name = 'Renamed' where id = '20000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000000',true);
select pg_temp.assert_true((select name = 'Renamed' from public.get_recent_modules() limit 1), 'Names stay current');
reset role;
delete from public.modules where id = '20000000-0000-4000-8000-000000000002';
select pg_temp.assert_true(not exists(select 1 from public.module_visits
  where module_id = '20000000-0000-4000-8000-000000000002'), 'Module deletion cascades');
rollback;
