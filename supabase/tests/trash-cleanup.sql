begin;
create function pg_temp.assert_true(ok boolean, message text) returns void
language plpgsql as $$ begin
  if ok is distinct from true then raise exception 'Assertion failed: %', message; end if;
end; $$;

insert into auth.users(id) values ('40000000-0000-4000-8000-000000000000');
insert into public.modules(id,user_id,name,position) values
 ('40000001-0000-4000-8000-000000000000','40000000-0000-4000-8000-000000000000','Cleanup test',1000);
insert into public.chapters(id,user_id,module_id,slug,title,position) values
 ('40000002-0000-4000-8000-000000000000','40000000-0000-4000-8000-000000000000','40000001-0000-4000-8000-000000000000','chapter','Chapter',1000);
insert into public.topics(id,user_id,chapter_id,slug,title,position) values
 ('40000003-0000-4000-8000-000000000000','40000000-0000-4000-8000-000000000000','40000002-0000-4000-8000-000000000000','topic','Topic',1000);
insert into public.topic_images(id,user_id,topic_id,storage_key,original_filename,format,width,height,bytes,position) values
 ('40000004-0000-4000-8000-000000000000','40000000-0000-4000-8000-000000000000','40000003-0000-4000-8000-000000000000','cleanup-test/image.webp','image.webp','webp',1,1,1,1000);
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000000',true);
set local role authenticated;
do $$ declare trash_id uuid; begin
  trash_id := public.move_to_trash('topic','40000003-0000-4000-8000-000000000000');
  perform public.restore_trash_item(trash_id);
  begin
    perform public.purge_trash_item(trash_id);
    raise exception 'Purging restored item unexpectedly succeeded';
  exception when raise_exception then
    if SQLERRM = 'Purging restored item unexpectedly succeeded' then raise; end if;
  end;
end; $$;
reset role;
select pg_temp.assert_true(not exists(select 1 from public.trash_image_deletions where storage_key = 'cleanup-test/image.webp'), 'Restored images are never queued');
set local role authenticated;
do $$ declare trash_id uuid; begin
  trash_id := public.move_to_trash('topic','40000003-0000-4000-8000-000000000000');
  perform public.purge_trash_item(trash_id);
  begin
    perform public.restore_trash_item(trash_id);
    raise exception 'Restoring purged item unexpectedly succeeded';
  exception when raise_exception then
    if SQLERRM = 'Restoring purged item unexpectedly succeeded' then raise; end if;
  end;
end; $$;
do $$ begin
  perform public.complete_trash_image_deletions(array['cleanup-test/image.webp']);
  raise exception 'User acknowledged image deletion';
exception when insufficient_privilege then null;
end; $$;
reset role;
select pg_temp.assert_true(not exists(select 1 from public.topic_images where id = '40000004-0000-4000-8000-000000000000'), 'Metadata purged');
select pg_temp.assert_true(exists(select 1 from public.trash_image_deletions where storage_key = 'cleanup-test/image.webp'), 'Image cleanup persists after metadata deletion');
set local role service_role;
select pg_temp.assert_true(exists(select 1 from public.trash_image_deletions where storage_key = 'cleanup-test/image.webp'), 'Worker can read cleanup queue');
select public.complete_trash_image_deletions(array['cleanup-test/image.webp']);
reset role;
select pg_temp.assert_true(not exists(select 1 from public.trash_image_deletions where storage_key = 'cleanup-test/image.webp'), 'Worker acknowledgement removes completed jobs');
rollback;
