create or replace function public.get_chapters_page(
 target_module_id uuid, page_offset integer default 0, page_size integer default 20,
 search_query text default '', sort_mode text default 'manual', search_topics boolean default false,
 target_chapter_id uuid default null, selected_chapter_ids uuid[] default null
) returns jsonb language plpgsql stable set search_path = '' as $$
declare result jsonb;
begin
 if page_offset is null or page_offset < 0 or page_size is null or page_size < 1 or page_size > 100
 or sort_mode is null or sort_mode not in ('manual','az','za','completed','incomplete','progress-desc','progress-asc') then
  raise exception 'Nieprawidłowe filtry rozdziałów.';
 end if;
 with summaries as (
  select c.id, c.slug, c.title, c.position, count(t.id)::integer as topics,
   count(t.id) filter(where t.completed)::integer as completed,
   (array_agg(t.id order by t.position,t.id) filter(where not t.completed))[1] as next_id,
   (array_agg(t.slug order by t.position,t.id) filter(where not t.completed))[1] as next_slug,
   coalesce(jsonb_agg(jsonb_build_object('id',t.id,'slug',t.slug,'title',t.title,'position',t.position,'completed',t.completed) order by t.position,t.id)
    filter(where search_topics and trim(search_query) <> '' and strpos(lower(t.title),lower(trim(search_query)))>0), '[]'::jsonb) as matches,
   count(t.id)>0 and coalesce(bool_and(t.completed),false) as is_completed,
   coalesce(round(100.0*count(t.id) filter(where t.completed)/nullif(count(t.id),0)),0) as progress
  from public.chapters c
  join public.modules m on m.id=c.module_id and m.user_id=c.user_id and m.trash_id is null
  left join public.topics t on t.chapter_id=c.id and t.user_id=c.user_id and t.trash_id is null
  where c.user_id=(select auth.uid()) and c.module_id=target_module_id and c.trash_id is null
   and (target_chapter_id is null or c.id=target_chapter_id)
   and (selected_chapter_ids is null or c.id=any(selected_chapter_ids))
  group by c.id
 ), filtered as (
  select * from summaries where coalesce(trim(search_query),'')='' or strpos(lower(title),lower(trim(search_query)))>0
   or (search_topics and jsonb_array_length(matches)>0)
 ), ranked as (
  select *, row_number() over(order by
   case when sort_mode='az' then lower(title) end asc,
   case when sort_mode='za' then lower(title) end desc,
   case when sort_mode='completed' then is_completed::integer end desc,
   case when sort_mode='incomplete' then is_completed::integer end asc,
   case when sort_mode='progress-desc' then progress end desc,
   case when sort_mode='progress-asc' then progress end asc,
   position,id) as rank
  from filtered
 ), page as (select * from ranked order by rank limit page_size offset page_offset)
 select jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object(
  'id',id,'slug',slug,'title',title,'position',position,'topicsCount',topics,'completedTopicsCount',completed,
  'firstIncompleteTopicId',next_id,'firstIncompleteTopicSlug',next_slug,'topics',matches,'topicsStatus','idle'
 ) order by rank) from page),'[]'::jsonb), 'total',(select count(*) from filtered),
 'hasMore',page_offset+page_size<(select count(*) from filtered)) into result;
 return result;
end;
$$;
revoke all on function public.get_chapters_page(uuid,integer,integer,text,text,boolean,uuid,uuid[]) from public,anon;
grant execute on function public.get_chapters_page(uuid,integer,integer,text,text,boolean,uuid,uuid[]) to authenticated,service_role;

create or replace function public.move_chapter_relative(target_module_id uuid, moved_chapter_id uuid, anchor_chapter_id uuid, insert_before boolean)
returns void language plpgsql set search_path = '' as $$
declare ordered_ids uuid[]; anchor_index integer;
begin
 -- Serialize all relative moves within a module, including concurrent sessions.
 perform 1 from public.modules where id=target_module_id and user_id=(select auth.uid()) and trash_id is null for update;
 if not found then raise exception 'Moduł jest niedostępny.'; end if;
 if moved_chapter_id=anchor_chapter_id or insert_before is null then raise exception 'Nieprawidłowy rozdział docelowy.'; end if;
 perform 1 from public.chapters where id=moved_chapter_id and module_id=target_module_id and user_id=(select auth.uid()) and trash_id is null;
 if not found then raise exception 'Rozdział jest niedostępny.'; end if;
 select array_agg(c.id order by c.position,c.id) into ordered_ids from public.chapters c
 where c.module_id=target_module_id and c.user_id=(select auth.uid()) and c.trash_id is null and c.id<>moved_chapter_id;
 anchor_index:=array_position(ordered_ids,anchor_chapter_id);
 if anchor_index is null then raise exception 'Rozdział docelowy jest niedostępny.'; end if;
 if not insert_before then anchor_index:=anchor_index+1; end if;
 ordered_ids:=coalesce(ordered_ids[1:anchor_index-1],'{}'::uuid[]) || array[moved_chapter_id] || coalesce(ordered_ids[anchor_index:cardinality(ordered_ids)],'{}'::uuid[]);
 update public.chapters c set position=ordered.ordinality*1000
 from unnest(ordered_ids) with ordinality as ordered(id,ordinality)
 where c.id=ordered.id and c.user_id=(select auth.uid()) and c.module_id=target_module_id;
end;
$$;
revoke all on function public.move_chapter_relative(uuid,uuid,uuid,boolean) from public,anon;
grant execute on function public.move_chapter_relative(uuid,uuid,uuid,boolean) to authenticated,service_role;

-- New chapters are appended after the entire module, including unloaded pages.
CREATE OR REPLACE FUNCTION "public"."create_chapter_with_topics"("target_module_id" "uuid", "new_chapter" "jsonb", "new_topics" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  owner_id uuid := (select auth.uid());
  chapter_id uuid;
begin
  if owner_id is null then
    raise exception 'Użytkownik nie jest zalogowany.';
  end if;
  perform 1 from public.modules where id=target_module_id and user_id=owner_id and trash_id is null for update;
  if not found then raise exception 'Nie znaleziono modułu.'; end if;
  if jsonb_typeof(new_chapter) is distinct from 'object'
    or btrim(coalesce(new_chapter ->> 'title', '')) = ''
    or btrim(coalesce(new_chapter ->> 'slug', '')) = ''
  then
    raise exception 'Nieprawidłowy rozdział.';
  end if;
  if jsonb_typeof(new_topics) is distinct from 'array' then
    raise exception 'Nieprawidłowa lista tematów.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(new_topics) as topic(value)
    where btrim(coalesce(topic.value ->> 'title', '')) = ''
      or btrim(coalesce(topic.value ->> 'slug', '')) = ''
      or jsonb_typeof(topic.value -> 'content') is distinct from 'object'
  ) then
    raise exception 'Nieprawidłowy temat.';
  end if;

  insert into public.chapters (
    id,
    user_id,
    module_id,
    slug,
    title,
    position
  ) values (
    (new_chapter ->> 'id')::uuid,
    owner_id,
    target_module_id,
    new_chapter ->> 'slug',
    new_chapter ->> 'title',
    (select coalesce(max(c.position),0)+1000 from public.chapters c where c.module_id=target_module_id and c.user_id=owner_id and c.trash_id is null)
  ) returning id into chapter_id;

  insert into public.topics (
    id,
    user_id,
    chapter_id,
    slug,
    title,
    content,
    completed,
    position
  )
  select
    topic.id,
    owner_id,
    chapter_id,
    topic.slug,
    topic.title,
    topic.content,
    coalesce(topic.completed, false),
    topic.position
  from jsonb_to_recordset(new_topics) as topic(
    id uuid,
    slug text,
    title text,
    content jsonb,
    completed boolean,
    position bigint
  );
end;
$$;

