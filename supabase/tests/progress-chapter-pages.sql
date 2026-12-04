begin;
insert into auth.users(id) values ('70000000-0000-4000-8000-000000000001'), ('70000000-0000-4000-8000-000000000002');
insert into public.modules(id, user_id, name, position) values
 ('70000001-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 'Pages test', 1000);
insert into public.chapters(id, user_id, module_id, slug, title, position)
select ('70000002-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
 '70000000-0000-4000-8000-000000000001', '70000001-0000-4000-8000-000000000001',
 'chapter-' || n, 'Chapter ' || n, n * 1000 from generate_series(1,25) n;
insert into public.topics(id,user_id,chapter_id,slug,title,position,content)
values ('70000003-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','70000002-0000-4000-8000-000000000025','needle','Needle topic',1000,'{}'::jsonb);
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $$ declare overview jsonb; begin
 if (select count(*) from public.get_progress_chapters_page('70000001-0000-4000-8000-000000000001',0,20)) <> 21 then raise exception 'First page must include a next-page sentinel'; end if;
 if (select count(*) from public.get_progress_chapters_page('70000001-0000-4000-8000-000000000001',20,20)) <> 5 then raise exception 'Wrong last page size'; end if;
 if (select title from public.get_progress_chapters_page('70000001-0000-4000-8000-000000000001',20,20) limit 1) <> 'Chapter 21' then raise exception 'Unstable chapter order'; end if;
 overview := public.get_progress_overview_statistics('70000001-0000-4000-8000-000000000001');
 if overview->'chapters' <> '[]'::jsonb or overview ? 'topics' then raise exception 'Overview returns full lists'; end if;
 if (overview->'summary'->>'totalChapters')::integer <> 25 then raise exception 'Overview totals truncated'; end if;
end; $$;
do $$ declare page jsonb; begin
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001');
 if jsonb_array_length(page->'items')<>20 or (page->>'total')::integer<>25 or not (page->>'hasMore')::boolean then raise exception 'Wrong chapter page'; end if;
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001',20);
 if jsonb_array_length(page->'items')<>5 or (page->'items'->0->>'title')<>'Chapter 21' or (page->>'hasMore')::boolean then raise exception 'Wrong final chapter page'; end if;
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001',0,20,'Needle','manual',true);
 if (page->>'total')::integer<>1 or page->'items'->0->'topics'->0->>'title'<>'Needle topic' then raise exception 'Search missed unloaded topic'; end if;
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001',0,20,'Needle','manual',false);
 if (page->>'total')::integer<>0 then raise exception 'Module title search unexpectedly includes topics'; end if;
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001',0,20,'Chapter 25');
 if (page->>'total')::integer<>1 then raise exception 'Search missed unloaded chapter'; end if;
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001',0,20,'','manual',false,'70000002-0000-4000-8000-000000000025');
 if (page->'items'->0->>'title')<>'Chapter 25' then raise exception 'Direct chapter load failed'; end if;
 perform public.move_chapter_relative('70000001-0000-4000-8000-000000000001','70000002-0000-4000-8000-000000000001','70000002-0000-4000-8000-000000000020',false);
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001');
 if (page->'items'->19->>'title')<>'Chapter 1' then raise exception 'Relative move failed'; end if;
 page:=public.get_chapters_page('70000001-0000-4000-8000-000000000001',20);
 if (page->'items'->0->>'title')<>'Chapter 21' then raise exception 'Move corrupted unloaded order'; end if;
end; $$;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000002', true);
do $$ begin
 if (public.get_chapters_page('70000001-0000-4000-8000-000000000001')->>'total')::integer<>0 then raise exception 'Cross-user chapter page leak'; end if;
 begin
  perform public.move_chapter_relative('70000001-0000-4000-8000-000000000001','70000002-0000-4000-8000-000000000001','70000002-0000-4000-8000-000000000020',true);
  raise exception 'Cross-user move accepted';
 exception when others then
  if sqlerrm='Cross-user move accepted' then raise; end if;
 end;
 if exists (select 1 from public.get_progress_chapters_page('70000001-0000-4000-8000-000000000001',0,20)) then raise exception 'Cross-user data leak'; end if;
end; $$;
rollback;
