begin;
insert into auth.users(id) values ('60000000-0000-4000-8000-000000000001'), ('60000000-0000-4000-8000-000000000002');
insert into public.modules(id, user_id, name, position) values
  ('60000001-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Description test', 1000);
insert into public.chapters(id, user_id, module_id, slug, title, position) values
  ('60000002-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '60000001-0000-4000-8000-000000000001', 'chapter', 'Chapter', 1000);
select set_config('request.jwt.claim.sub', '60000000-0000-4000-8000-000000000001', true);
set local role authenticated;
update public.modules set description = 'Module context' where id = '60000001-0000-4000-8000-000000000001';
update public.chapters set description = repeat('a',1000) where id = '60000002-0000-4000-8000-000000000001';
do $$ begin
  if not exists (select 1 from public.modules where description = 'Module context') then raise exception 'Owner description update failed'; end if;
  begin
    update public.modules set description = repeat('a',1001);
    raise exception 'Overlong module description accepted';
  exception when check_violation then null; end;
  begin
    update public.chapters set description = repeat('a',1001);
    raise exception 'Overlong chapter description accepted';
  exception when check_violation then null; end;
end; $$;
select set_config('request.jwt.claim.sub', '60000000-0000-4000-8000-000000000002', true);
do $$ declare changed integer; begin
  update public.modules set description = 'Other user';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Cross-user module update accepted'; end if;
  update public.chapters set description = 'Other user';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Cross-user chapter update accepted'; end if;
end; $$;
rollback;
