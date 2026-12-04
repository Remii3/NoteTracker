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
    'modules', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name,
      'chapters', chapters, 'completedChapters', completed_chapters,
      'topics', topics, 'completedTopics', completed_topics
    ) order by position) from module_progress), '[]'::jsonb),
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


create or replace function public.get_progress_chapters_page(
  target_module_id uuid, page_offset integer default 0, page_size integer default 20
) returns table(id uuid, module_id uuid, title text, topics integer, completed_topics integer)
language plpgsql stable set search_path = '' as $$
begin
  if page_offset < 0 or page_size < 1 or page_size > 100 then
    raise exception 'Nieprawidłowy rozmiar strony.';
  end if;
  return query
  select c.id, c.module_id, c.title, count(t.id)::integer,
    count(t.id) filter (where t.completed)::integer
  from public.chapters c
  join public.modules m on m.id = c.module_id and m.user_id = c.user_id
  left join public.topics t on t.chapter_id = c.id and t.user_id = c.user_id and t.trash_id is null
  where c.user_id = (select auth.uid()) and c.module_id = target_module_id
    and c.trash_id is null and m.trash_id is null
  group by c.id
  order by coalesce(round(100.0 * count(t.id) filter (where t.completed) / nullif(count(t.id), 0)), 0) desc,
    c.position, c.id
  limit page_size + 1 offset page_offset;
end;
$$;
revoke all on function public.get_progress_chapters_page(uuid, integer, integer) from public, anon;
grant execute on function public.get_progress_chapters_page(uuid, integer, integer) to authenticated, service_role;

-- Gallery requires an authenticated user, like the other application RPCs.
revoke execute on function public.get_module_gallery_sections(uuid, text, integer, integer, integer, text) from anon;
