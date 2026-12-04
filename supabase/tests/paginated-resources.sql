begin;
insert into auth.users(id) values ('81000000-0000-4000-8000-000000000001'),('81000000-0000-4000-8000-000000000002');
insert into public.modules(id,user_id,name,position)
select ('81000001-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'81000000-0000-4000-8000-000000000001','Module '||lpad(n::text,2,'0'),n*1000 from generate_series(1,22) n;
insert into public.chapters(id,user_id,module_id,slug,title,position) values
 ('81000002-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','81000001-0000-4000-8000-000000000001','chapter','Chapter',1000);
insert into public.topics(id,user_id,chapter_id,slug,title,position,content)
select ('81000003-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'81000000-0000-4000-8000-000000000001','81000002-0000-4000-8000-000000000001','topic-'||n,'Topic '||n,n*1000,'{"type":"doc","content":[]}'::jsonb from generate_series(1,12) n;
update public.topics set completed=true where id='81000003-0000-4000-8000-000000000002';
insert into public.exam_plans(id,user_id,module_id,name,exam_date) values
 ('81000004-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','81000001-0000-4000-8000-000000000001','Plan','2026-12-30');
insert into public.exam_plan_assignments(exam_plan_id,user_id,topic_id,scheduled_for,position,workload_points)
select '81000004-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001',('81000003-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'2026-12-05',n,2 from generate_series(1,12) n;
insert into public.study_task_deferrals(user_id,task_type,task_id,deferred_until) values
 ('81000000-0000-4000-8000-000000000001','topic','81000003-0000-4000-8000-000000000001','2026-12-06');
insert into public.trash_items(id,user_id,item_type,item_id,title,deleted_at)
select ('81000005-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'81000000-0000-4000-8000-000000000001','question',('81000006-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Deleted '||n,'2026-12-01'::timestamptz+n*interval '1 minute' from generate_series(1,25) n;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$ declare payload jsonb; begin
 if (select count(*) from public.get_progress_modules_page(0,20))<>21 then raise exception 'Missing module sentinel'; end if;
 if (select count(*) from public.get_progress_modules_page(20,20))<>2 then raise exception 'Wrong last module page'; end if;
 payload:=public.get_progress_overview_statistics();
 if payload->'modules'<>'[]'::jsonb or (payload->'summary'->>'totalModules')::integer<>22 then raise exception 'Overview truncates totals or returns full module cards'; end if;
 payload:=public.get_exam_plan_topics_page('81000001-0000-4000-8000-000000000001',selected_topic_ids=>array['81000003-0000-4000-8000-000000000003'::uuid]);
 if jsonb_array_length(payload->'topics')<>1 or payload->'topics'->0->>'id'<>'81000003-0000-4000-8000-000000000003' then raise exception 'Plan fetch includes unselected topics'; end if;
 payload:=public.get_today_scheduled_topics('2026-12-05');
 if jsonb_array_length(payload)<>8 or payload->0->>'title'<>'Topic 3' or payload->7->>'title'<>'Topic 10' then raise exception 'Today limit/filter/order failed'; end if;
 if (select count(*) from public.list_trash_items_numbered_page(0,20))<>21 then raise exception 'Missing trash sentinel'; end if;
 if (select count(*) from public.list_trash_items_numbered_page(1,20))<>5 then raise exception 'Wrong trash page'; end if;
 if (select title from public.list_trash_items_numbered_page(1,20) limit 1)<>'Deleted 5' then raise exception 'Wrong trash order'; end if;
end; $$;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.get_progress_modules_page()) then raise exception 'Cross-user module leak'; end if;
 if exists(select 1 from public.list_trash_items_numbered_page()) then raise exception 'Cross-user trash leak'; end if;
 if public.get_today_scheduled_topics('2026-12-05')<>'[]'::jsonb then raise exception 'Cross-user Today leak'; end if;
 begin
  perform public.get_exam_plan_topics_page('81000001-0000-4000-8000-000000000001',selected_topic_ids=>array['81000003-0000-4000-8000-000000000003'::uuid]);
  raise exception 'Cross-user plan fetch accepted';
 exception when others then if sqlerrm='Cross-user plan fetch accepted' then raise; end if; end;
end; $$;
rollback;
