begin;
insert into auth.users(id) values ('82000000-0000-4000-8000-000000000001'),('82000000-0000-4000-8000-000000000002');
insert into public.modules(id,user_id,name,position) values ('82000001-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','Images',1000);
insert into public.chapters(id,user_id,module_id,slug,title,position) values ('82000002-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','82000001-0000-4000-8000-000000000001','chapter','Chapter',1000);
insert into public.topics(id,user_id,chapter_id,slug,title,position,content)
select ('82000003-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'82000000-0000-4000-8000-000000000001','82000002-0000-4000-8000-000000000001','topic-'||n,'Topic '||n,n*1000,'{}'::jsonb from generate_series(1,2) n;
insert into public.topic_images(id,topic_id,user_id,storage_key,original_filename,format,width,height,bytes,position)
select ('82000004-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'82000003-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','image-'||n,'image-'||n,'webp',10,10,10,n from generate_series(1,10) n;
insert into public.topic_images(id,topic_id,user_id,storage_key,original_filename,format,width,height,bytes,position) values
 ('82000004-0000-4000-8000-000000000011','82000003-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000001','other','other','webp',10,10,10,1);
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$ declare image_ids uuid[]; begin
 perform public.move_topic_image_relative('82000003-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000008',false);
 select array_agg(id order by position,id) into image_ids from public.topic_images where topic_id='82000003-0000-4000-8000-000000000001';
 if image_ids[8]<>'82000004-0000-4000-8000-000000000001'::uuid or image_ids[9]<>'82000004-0000-4000-8000-000000000009'::uuid or image_ids[10]<>'82000004-0000-4000-8000-000000000010'::uuid then raise exception 'Moving within a loaded prefix corrupted the unloaded tail'; end if;
 perform public.move_topic_image_relative('82000003-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000008','82000004-0000-4000-8000-000000000002',true);
 if (select id from public.topic_images where topic_id='82000003-0000-4000-8000-000000000001' order by position,id limit 1)<>'82000004-0000-4000-8000-000000000008'::uuid then raise exception 'Moving before the first image failed'; end if;
 begin
  perform public.move_topic_image_relative('82000003-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000011',false);
  raise exception 'Cross-topic image anchor accepted';
 exception when others then if sqlerrm='Cross-topic image anchor accepted' then raise; end if; end;
end; $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin
  perform public.move_topic_image_relative('82000003-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000001','82000004-0000-4000-8000-000000000008',false);
  raise exception 'Cross-user image move accepted';
 exception when others then if sqlerrm='Cross-user image move accepted' then raise; end if; end;
end; $$;
rollback;
