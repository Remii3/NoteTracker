CREATE OR REPLACE FUNCTION "public"."get_exam_plan_topics_page"("target_module_id" "uuid", "target_chapter_ids" "uuid"[] DEFAULT NULL::"uuid"[], "timezone_name" "text" DEFAULT 'UTC'::"text", "search_query" "text" DEFAULT NULL::"text", "after_chapter_position" bigint DEFAULT NULL::bigint, "after_topic_position" bigint DEFAULT NULL::bigint, "after_id" "uuid" DEFAULT NULL::"uuid", "result_limit" integer DEFAULT 100, "selected_topic_ids" uuid[] DEFAULT NULL) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare
  result_value jsonb;
begin
  if not exists (
    select 1
    from public.modules as module
    where module.id = target_module_id
      and module.user_id = (select auth.uid())
      and module.trash_id is null
  ) or not exists (
    select 1
    from pg_catalog.pg_timezone_names
    where name = timezone_name
  ) or result_limit is null
  or result_limit not between 1 and 100
  or (search_query is not null and length(trim(search_query)) < 2)
  or num_nonnulls(
    after_chapter_position,
    after_topic_position,
    after_id
  ) not in (0, 3)
  then
    raise exception 'Nieprawidłowe parametry listy tematów.';
  end if;

  with matching_topics as (
    select topic.id,
      topic.chapter_id,
      chapter.title as chapter_title,
      chapter.position as chapter_position,
      topic.title,
      topic.completed,
      topic.position,
      topic.content
    from public.topics as topic
    join public.chapters as chapter
      on chapter.id = topic.chapter_id
      and chapter.user_id = topic.user_id
    where (selected_topic_ids is not null and topic.id = any(selected_topic_ids))
      and chapter.module_id = target_module_id
      and chapter.user_id = (select auth.uid())
      and chapter.trash_id is null
      and topic.trash_id is null
      and (
        target_chapter_ids is null
        or topic.chapter_id = any(target_chapter_ids)
      )
      and (
        search_query is null
        or lower(topic.title) like '%' || lower(trim(search_query)) || '%'
        or lower(chapter.title) like '%' || lower(trim(search_query)) || '%'
      )
      and (
        after_chapter_position is null
        or (chapter.position, topic.position, topic.id) > (
          after_chapter_position,
          after_topic_position,
          after_id
        )
      )
    order by chapter.position, topic.position, topic.id
    limit result_limit + 1
  ),
  visible_topics as (
    select topic.*,
      case
        when length(topic.content::text) < 800 then 1
        when length(topic.content::text) < 2500 then 2
        when length(topic.content::text) < 6000 then 4
        else 6
      end as workload_points
    from matching_topics as topic
    order by topic.chapter_position, topic.position, topic.id
    limit result_limit
  ),
  question_stats as (
    select question.topic_id,
      count(*)::integer as question_count,
      count(*) filter (where review_state.due_at <= now())::integer
        as due_review_count
    from public.questions as question
    join visible_topics as topic on topic.id = question.topic_id
    left join public.question_review_states as review_state
      on review_state.user_id = question.user_id
      and review_state.question_id = question.id
    where question.user_id = (select auth.uid())
      and question.trash_id is null
    group by question.topic_id
  ),
  review_due_date_counts as (
    select question.topic_id,
      to_char(
        timezone(timezone_name, review_state.due_at),
        'YYYY-MM-DD'
      ) as due_date,
      count(*)::integer as due_count
    from public.questions as question
    join visible_topics as topic on topic.id = question.topic_id
    join public.question_review_states as review_state
      on review_state.user_id = question.user_id
      and review_state.question_id = question.id
    where question.user_id = (select auth.uid())
      and question.trash_id is null
    group by question.topic_id, 2
  ),
  review_due_stats as (
    select due.topic_id,
      jsonb_agg(jsonb_build_object(
        'date', due.due_date,
        'count', due.due_count
      ) order by due.due_date) as review_due_date_counts
    from review_due_date_counts as due
    group by due.topic_id
  )
  select jsonb_build_object(
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', topic.id,
        'chapterId', topic.chapter_id,
        'chapterTitle', topic.chapter_title,
        'title', topic.title,
        'completed', topic.completed,
        'workloadPoints', topic.workload_points,
        'workloadSource', 'automatic',
        'questionCount', coalesce(stats.question_count, 0),
        'dueReviewCount', coalesce(stats.due_review_count, 0),
        'reviewDueDateCounts', coalesce(
          due.review_due_date_counts,
          '[]'::jsonb
        )
      ) order by topic.chapter_position, topic.position, topic.id)
      from visible_topics as topic
      left join question_stats as stats on stats.topic_id = topic.id
      left join review_due_stats as due on due.topic_id = topic.id
    ), '[]'::jsonb),
    'hasMore', (select count(*) > result_limit from matching_topics),
    'nextCursor', case
      when (select count(*) > result_limit from matching_topics) then (
        select jsonb_build_object(
          'chapterPosition', topic.chapter_position,
          'topicPosition', topic.position,
          'id', topic.id
        )
        from visible_topics as topic
        order by topic.chapter_position desc, topic.position desc, topic.id desc
        limit 1
      )
      else null
    end
  ) into result_value;

  return result_value;
end;
$$;

revoke all on function public.get_exam_plan_topics_page(uuid,uuid[],text,text,bigint,bigint,uuid,integer,uuid[]) from public,anon;
grant execute on function public.get_exam_plan_topics_page(uuid,uuid[],text,text,bigint,bigint,uuid,integer,uuid[]) to authenticated,service_role;

create or replace function public.get_progress_modules_page(page_offset integer default 0,page_size integer default 20)
returns table(id uuid,name text,chapters integer,completed_chapters integer,topics integer,completed_topics integer)
language plpgsql stable set search_path = '' as $$
begin
 if page_offset is null or page_offset<0 or page_size is null or page_size not between 1 and 100 then raise exception 'Nieprawidłowy rozmiar strony.'; end if;
 return query select m.id,m.name,m.chapters_count,m.completed_chapters_count,m.topics_count,m.completed_topics_count
 from public.get_module_summaries() m
 order by coalesce(round(100.0*m.completed_topics_count/nullif(m.topics_count,0)),0) desc,m.name,m.id
 limit page_size+1 offset page_offset;
end;
$$;
revoke all on function public.get_progress_modules_page(integer,integer) from public,anon;
grant execute on function public.get_progress_modules_page(integer,integer) to authenticated,service_role;

CREATE OR REPLACE FUNCTION "public"."get_progress_overview_statistics"("target_module_id" "uuid" DEFAULT NULL::"uuid", "range_days" integer DEFAULT 30, "timezone_name" "text" DEFAULT 'UTC'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare result jsonb;
begin
  if range_days not in (0, 7, 30, 90)
    or not exists (
      select 1 from pg_catalog.pg_timezone_names where name = timezone_name
    )
    or (target_module_id is not null and not exists (
      select 1 from public.modules
      where id = target_module_id
        and user_id = (select auth.uid())
        and trash_id is null
    ))
  then
    raise exception 'Nieprawidłowe filtry statystyk postępu.';
  end if;

  with recursive
  params as (
    select timezone(timezone_name, now())::date as today,
      case
        when range_days = 0 then null
        else timezone(timezone_name, now())::date - (range_days - 1)
      end as cutoff
  ), owned_topics as (
    select topic.id, topic.chapter_id, chapter.module_id,
      topic.title, topic.position, topic.completed, topic.first_completed_at
    from public.topics as topic
    join public.chapters as chapter
      on chapter.id = topic.chapter_id and chapter.user_id = topic.user_id
    join public.modules as module
      on module.id = chapter.module_id and module.user_id = topic.user_id
    where topic.user_id = (select auth.uid())
      and topic.trash_id is null
      and chapter.trash_id is null
      and module.trash_id is null
      and (target_module_id is null or module.id = target_module_id)
  ), chapter_progress as (
    select chapter.id, chapter.module_id, chapter.title, chapter.position,
      count(topic.id)::integer as topics,
      count(topic.id) filter (where topic.completed)::integer as completed_topics
    from public.chapters as chapter
    join public.modules as module
      on module.id = chapter.module_id and module.user_id = chapter.user_id
    left join owned_topics as topic on topic.chapter_id = chapter.id
    where chapter.user_id = (select auth.uid())
      and chapter.trash_id is null
      and module.trash_id is null
      and (target_module_id is null or module.id = target_module_id)
    group by chapter.id, chapter.module_id, chapter.title, chapter.position
  ), module_progress as (
    select module.id, module.name, module.position,
      count(chapter.id)::integer as chapters,
      count(chapter.id) filter (
        where chapter.topics > 0 and chapter.completed_topics = chapter.topics
      )::integer as completed_chapters,
      coalesce(sum(chapter.topics), 0)::integer as topics,
      coalesce(sum(chapter.completed_topics), 0)::integer as completed_topics
    from public.modules as module
    left join chapter_progress as chapter on chapter.module_id = module.id
    where module.user_id = (select auth.uid())
      and module.trash_id is null
      and (target_module_id is null or module.id = target_module_id)
    group by module.id, module.name, module.position
  ), completion_dates as (
    select distinct timezone(timezone_name, first_completed_at)::date as completed_date
    from owned_topics
    where first_completed_at is not null
  ), numbered_dates as (
    select completed_date,
      completed_date - (row_number() over (order by completed_date))::integer as island
    from completion_dates
  ), streaks as (
    select min(completed_date) as started_on,
      max(completed_date) as ended_on,
      count(*)::integer as days
    from numbered_dates group by island
  ), first_date as (
    select case
      when range_days > 0 then (select cutoff from params)
      else coalesce(
        (select min(completed_date) from completion_dates),
        (select today from params)
      )
    end as value
  ), calendar as (
    select generate_series(
      (select value from first_date),
      (select today from params),
      interval '1 day'
    )::date as day
  ), daily as (
    select calendar.day,
      count(topic.id)::integer as completed_topics
    from calendar
    left join owned_topics as topic
      on timezone(timezone_name, topic.first_completed_at)::date = calendar.day
    group by calendar.day
  ), weekly_totals as (
    select date_trunc(
        'week', timezone(timezone_name, first_completed_at)
      )::date as week_started_on,
      count(*)::integer as completed_topics
    from owned_topics
    where first_completed_at is not null
    group by week_started_on
  ), weekly as (
    select
      coalesce((
        select completed_topics from weekly_totals, params
        where week_started_on = date_trunc('week', params.today)::date
      ), 0)::integer as completed_topics,
      coalesce((select max(completed_topics) from weekly_totals), 0)::integer
        as best_completed_topics
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'totalModules', count(*),
      'completedModules', count(*) filter (
        where topics > 0 and completed_topics = topics
      ),
      'totalChapters', coalesce(sum(chapters), 0),
      'completedChapters', coalesce(sum(completed_chapters), 0),
      'totalTopics', coalesce(sum(topics), 0),
      'completedTopics', coalesce(sum(completed_topics), 0),
      'remainingTopics', coalesce(sum(topics - completed_topics), 0),
      'currentStreak', coalesce((
        select days from streaks, params
        where ended_on = (select max(completed_date) from completion_dates)
          and ended_on >= params.today - 1
      ), 0),
      'longestStreak', coalesce((select max(days) from streaks), 0)
    ),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'date', day, 'completedTopics', completed_topics
    ) order by day) from daily), '[]'::jsonb),
    'modules', '[]'::jsonb,
    'chapters', '[]'::jsonb,
    'weeklyGoal', jsonb_build_object(
      'topics', coalesce((
        select weekly_topics from public.study_goals
        where user_id = (select auth.uid())
      ), 5),
      'completedTopics', (select completed_topics from weekly),
      'bestCompletedTopics', (select best_completed_topics from weekly)
    )
  ) into result
  from module_progress;

  return result;
end;
$$;


CREATE OR REPLACE FUNCTION "private"."list_trash_items_numbered_page"("page_cursor_deleted_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "page_cursor_id" "uuid" DEFAULT NULL::"uuid", "requested_page_size" integer DEFAULT 20, requested_page_number integer DEFAULT 0) RETURNS TABLE("id" "uuid", "item_type" "text", "item_id" "uuid", "title" "text", "deleted_at" timestamp with time zone, "purge_after" timestamp with time zone, "source_path" "text"[], "tree" "jsonb", "total_count" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  owner_id uuid := (select auth.uid());
  safe_page_size integer := least(greatest(coalesce(requested_page_size, 10), 1), 50);
begin
  if owner_id is null then
    raise exception 'Sesja wygasła.';
  end if;
  if (page_cursor_deleted_at is null) <> (page_cursor_id is null) then
    raise exception 'Nieprawidłowy kursor strony.';
  end if;

  if requested_page_number is null or requested_page_number < 0 then raise exception 'Nieprawidłowa strona kosza.'; end if;
  return query
  with selected_items as materialized (
    select trash.*
    from public.trash_items as trash
    where trash.user_id = owner_id
      and (
        page_cursor_deleted_at is null
        or (trash.deleted_at, trash.id) < (page_cursor_deleted_at, page_cursor_id)
      )
    order by trash.deleted_at desc, trash.id desc
    limit safe_page_size + 1 offset requested_page_number::bigint * safe_page_size
  )
  select
    selected.id,
    selected.item_type,
    selected.item_id,
    selected.title,
    selected.deleted_at,
    selected.purge_after,
    case selected.item_type
      when 'chapter' then array_remove(array[
        (select module.name
         from public.chapters as chapter
         join public.modules as module on module.id = chapter.module_id
         where chapter.id = selected.item_id and chapter.user_id = owner_id)
      ], null)
      when 'topic' then array_remove(array[
        (select module.name
         from public.topics as topic
         join public.chapters as chapter on chapter.id = topic.chapter_id
         join public.modules as module on module.id = chapter.module_id
         where topic.id = selected.item_id and topic.user_id = owner_id),
        (select chapter.title
         from public.topics as topic
         join public.chapters as chapter on chapter.id = topic.chapter_id
         where topic.id = selected.item_id and topic.user_id = owner_id)
      ], null)
      when 'image' then array_remove(array[
        (select module.name
         from public.topic_images as image
         join public.topics as topic on topic.id = image.topic_id
         join public.chapters as chapter on chapter.id = topic.chapter_id
         join public.modules as module on module.id = chapter.module_id
         where image.id = selected.item_id and image.user_id = owner_id),
        (select chapter.title
         from public.topic_images as image
         join public.topics as topic on topic.id = image.topic_id
         join public.chapters as chapter on chapter.id = topic.chapter_id
         where image.id = selected.item_id and image.user_id = owner_id),
        (select topic.title
         from public.topic_images as image
         join public.topics as topic on topic.id = image.topic_id
         where image.id = selected.item_id and image.user_id = owner_id)
      ], null)
      when 'question' then array_remove(array[
        (select module.name
         from public.questions as question
         join public.modules as module on module.id = question.module_id
         where question.id = selected.item_id and question.user_id = owner_id),
        (select chapter.title
         from public.questions as question
         join public.chapters as chapter on chapter.id = question.chapter_id
         where question.id = selected.item_id and question.user_id = owner_id),
        (select topic.title
         from public.questions as question
         join public.topics as topic on topic.id = question.topic_id
         where question.id = selected.item_id and question.user_id = owner_id)
      ], null)
      when 'study_session' then array_remove(array[
        (select module.name
         from public.study_sessions as session
         join public.modules as module on module.id = session.module_id
         where session.id = selected.item_id and session.user_id = owner_id)
      ], null)
      else array[]::text[]
    end as source_path,
    private.build_trash_tree(
      selected.id,
      selected.item_type,
      selected.item_id,
      selected.title
    ) as tree,
    (select count(*) from public.trash_items as counted where counted.user_id = owner_id) as total_count
  from selected_items as selected
  order by selected.deleted_at desc, selected.id desc;
end;
$$;

create or replace function public.list_trash_items_numbered_page(requested_page_number integer default 0, requested_page_size integer default 20) RETURNS TABLE("id" "uuid", "item_type" "text", "item_id" "uuid", "title" "text", "deleted_at" timestamp with time zone, "purge_after" timestamp with time zone, "source_path" "text"[], "tree" "jsonb", "total_count" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select * from private.list_trash_items_numbered_page(null,null,requested_page_size,requested_page_number);
$$;

revoke all on function private.list_trash_items_numbered_page(timestamptz,uuid,integer,integer) from public,anon;
grant execute on function private.list_trash_items_numbered_page(timestamptz,uuid,integer,integer) to authenticated,service_role;
revoke all on function public.list_trash_items_numbered_page(integer,integer) from public,anon;
grant execute on function public.list_trash_items_numbered_page(integer,integer) to authenticated,service_role;

create or replace function public.get_today_scheduled_topics(scheduled_on date)
returns jsonb language sql stable set search_path = '' as $$
 select coalesce(jsonb_agg(entry.payload order by entry.position,entry.id),'[]'::jsonb) from (
  select t.id,min(a.position) as position,jsonb_build_object(
   'id',t.id,'title',t.title,'topicSlug',t.slug,'chapterTitle',c.title,'chapterSlug',c.slug,
   'moduleId',m.id,'moduleName',m.name,'moduleSlug',m.slug
  ) as payload
  from public.exam_plan_assignments a
  join public.exam_plans p on p.id=a.exam_plan_id and p.user_id=a.user_id and p.status='active'
  join public.topics t on t.id=a.topic_id and t.user_id=a.user_id and t.trash_id is null and not t.completed
  join public.chapters c on c.id=t.chapter_id and c.user_id=t.user_id and c.trash_id is null
  join public.modules m on m.id=c.module_id and m.user_id=c.user_id and m.trash_id is null
  where a.user_id=(select auth.uid()) and a.scheduled_for=scheduled_on and a.completed_at is null
   and not exists(select 1 from public.study_task_deferrals d where d.user_id=a.user_id and d.task_type='topic' and d.task_id=t.id and d.deferred_until>scheduled_on)
  group by t.id,c.id,m.id
  order by min(a.position),t.id limit 8
 ) entry;
$$;
revoke all on function public.get_today_scheduled_topics(date) from public,anon;
grant execute on function public.get_today_scheduled_topics(date) to authenticated,service_role;
