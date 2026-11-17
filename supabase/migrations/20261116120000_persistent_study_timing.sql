-- Monotonic checkpoints let devices resume active time, including unanswered items.
alter table public.study_session_items
  add column active_duration_ms bigint not null default 0 check (active_duration_ms >= 0),
  add column question_elapsed_ms bigint not null default 0 check (question_elapsed_ms >= 0),
  add column answer_revealed boolean not null default false;
update public.study_session_items
set active_duration_ms = active_duration_seconds::bigint * 1000,
    question_elapsed_ms = active_duration_seconds::bigint * 1000,
    answer_revealed = result is not null;

create or replace function public.save_study_session_progress(
  target_session_id uuid, progress jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare entry jsonb; target_item uuid; active_ms bigint; question_ms bigint;
begin
  perform 1 from public.study_sessions
    where id = target_session_id and user_id = (select auth.uid())
      and trash_id is null and status = 'in_progress' for update;
  if not found then raise exception 'Sesja nie jest aktywna.'; end if;
  update public.study_sessions set configuration = configuration || '{"timingVersion":1}'::jsonb
    where id = target_session_id and user_id = (select auth.uid());
  if progress is null or jsonb_typeof(progress) <> 'array' or jsonb_array_length(progress) > 500 then
    raise exception 'Nieprawidłowy zapis czasu.';
  end if;
  for entry in select value from jsonb_array_elements(progress) loop
    target_item := (entry->>'id')::uuid;
    active_ms := (entry->>'activeDurationMs')::bigint;
    question_ms := (entry->>'questionElapsedMs')::bigint;
    if active_ms is null or question_ms is null or active_ms < 0
      or active_ms > 2678400000 or question_ms < 0 or question_ms > active_ms then
      raise exception 'Nieprawidłowy zapis czasu.';
    end if;
    update public.study_session_items set
      active_duration_ms = greatest(active_duration_ms, active_ms),
      active_duration_seconds = least(86400, greatest(active_duration_seconds,
        (greatest(active_duration_ms, active_ms) / 1000)::integer)),
      question_elapsed_ms = greatest(question_elapsed_ms, question_ms),
      answer_revealed = answer_revealed or coalesce((entry->>'answerRevealed')::boolean, false)
    where id = target_item and session_id = target_session_id
      and user_id = (select auth.uid());
    if not found then raise exception 'Nieprawidłowe pytanie sesji.'; end if;
  end loop;
end;
$$;
revoke all on function public.save_study_session_progress(uuid,jsonb) from public, anon;
grant execute on function public.save_study_session_progress(uuid,jsonb) to authenticated, service_role;

-- Create the session and its timer configuration in one transaction.
create or replace function public.create_question_study_session(
  target_module_id uuid, study_mode text, scope_mode text,
  selected_chapter_id uuid default null, selected_topic_id uuid default null,
  random_chapter_count integer default 3, requested_question_count integer default 20,
  hide_flashcard_options boolean default false,
  selected_ratings integer[] default '{}', selected_question_ids uuid[] default null,
  question_timer_seconds double precision default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare created_id uuid;
begin
  if question_timer_seconds is not null and
    (question_timer_seconds <= 0 or question_timer_seconds > 86400) then
    raise exception 'Czas na pytanie musi mieścić się w przedziale od 0 do 86400 sekund.';
  end if;
  if study_mode = 'flashcards' then
    created_id := public.create_filtered_flashcard_session(target_module_id, study_mode,
      scope_mode, selected_chapter_id, selected_topic_id, random_chapter_count,
      requested_question_count, hide_flashcard_options, selected_ratings, selected_question_ids);
  elsif study_mode = 'test' and selected_question_ids is null then
    created_id := public.create_study_session(target_module_id, study_mode, scope_mode,
      selected_chapter_id, selected_topic_id, random_chapter_count,
      requested_question_count, hide_flashcard_options);
  else raise exception 'Nieprawidłowy tryb sesji.';
  end if;
  update public.study_sessions set configuration = configuration ||
    jsonb_build_object('questionTimerSeconds', question_timer_seconds, 'timingVersion', 1)
    where id = created_id and user_id = (select auth.uid());
  return created_id;
end;
$$;
revoke all on function public.create_question_study_session(uuid,text,text,uuid,uuid,integer,integer,boolean,integer[],uuid[],double precision) from public, anon;
grant execute on function public.create_question_study_session(uuid,text,text,uuid,uuid,integer,integer,boolean,integer[],uuid[],double precision) to authenticated, service_role;

create or replace function public.study_session_active_seconds(target_session_id uuid)
returns integer language sql stable security invoker set search_path = '' as $$
  select floor(coalesce(sum(greatest(active_duration_ms, active_duration_seconds::bigint * 1000)) / 1000, 0))::integer
  from public.study_session_items
  where session_id = target_session_id and user_id = (select auth.uid());
$$;
revoke all on function public.study_session_active_seconds(uuid) from public, anon;
grant execute on function public.study_session_active_seconds(uuid) to authenticated, service_role;

-- Aggregate within the database, before the API row limit is applied.
create or replace function public.list_study_session_summaries(
  target_module_id uuid, session_status text default null,
  page_offset integer default 0, page_limit integer default 20
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with owned as (
    select * from public.study_sessions
    where user_id = (select auth.uid()) and module_id = target_module_id
      and trash_id is null and (session_status is null or status = session_status)
  ), page as (
    select * from owned order by started_at desc, id desc
    offset greatest(0, page_offset) limit least(1000, greatest(1, page_limit))
  ), summaries as (
    select s.started_at, s.id, jsonb_build_object(
      'id', s.id, 'mode', s.mode, 'status', s.status,
      'configuration', s.configuration, 'startedAt', s.started_at,
      'completedAt', s.completed_at,
      'activeDurationSeconds', public.study_session_active_seconds(s.id),
      'totalCount', count(i.id),
      'answeredCount', count(i.id) filter (where i.result is not null),
      'successfulCount', count(i.id) filter (where i.result in ('correct','remembered')),
      'ratingCounts', jsonb_build_object(
        '1', count(i.id) filter (where l.rating = 1),
        '2', count(i.id) filter (where l.rating = 2),
        '3', count(i.id) filter (where l.rating = 3),
        '4', count(i.id) filter (where l.rating = 4))
    ) as summary
    from page s left join public.study_session_items i on i.session_id = s.id and i.user_id = s.user_id
    left join lateral (select rating from public.question_review_logs
      where session_item_id = i.id and user_id = (select auth.uid())
      order by reviewed_at desc, id desc limit 1) l on true
    group by s.id, s.mode, s.status, s.configuration, s.started_at, s.completed_at
  ) select jsonb_build_object('sessions', coalesce((select jsonb_agg(summary order by started_at desc, id desc) from summaries), '[]'::jsonb),
    'total', (select count(*) from owned));
$$;
revoke all on function public.list_study_session_summaries(uuid,text,integer,integer) from public, anon;
grant execute on function public.list_study_session_summaries(uuid,text,integer,integer) to authenticated, service_role;

CREATE OR REPLACE FUNCTION "public"."get_study_statistics"("target_module_id" "uuid" DEFAULT NULL::"uuid", "range_days" integer DEFAULT 30, "study_mode" "text" DEFAULT NULL::"text", "timezone_name" "text" DEFAULT 'UTC'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare result jsonb;
begin
  if range_days not in (0, 7, 30, 90)
    or (study_mode is not null and study_mode not in ('flashcards', 'test'))
    or not exists (select 1 from pg_catalog.pg_timezone_names where name = timezone_name)
    or (target_module_id is not null and not exists (
      select 1 from public.modules
      where id = target_module_id and user_id = (select auth.uid()) and trash_id is null
    ))
  then raise exception 'Nieprawidłowe filtry statystyk.'; end if;

  with recursive
  params as (
    select timezone(timezone_name, now())::date as today,
      case when range_days = 0 then null
        else timezone(timezone_name, now())::date - (range_days - 1) end as cutoff
  ), eligible_sessions as (
    select session.*,
      timezone(timezone_name, session.started_at)::date as study_date
    from public.study_sessions as session, params
    where session.user_id = (select auth.uid())
      and session.trash_id is null
      and (target_module_id is null or session.module_id = target_module_id)
      and (study_mode is null or session.mode = study_mode)
  ), item_rows as (
    select item.*, session.module_id, session.mode, session.status,
      coalesce(timezone(timezone_name, item.answered_at)::date, session.study_date) as study_date,
      (item.result in ('correct', 'remembered')) as successful
    from public.study_session_items as item
    join eligible_sessions as session on session.id = item.session_id
    where item.result is not null
  ), all_activity_dates as (
    select distinct study_date from item_rows where study_date is not null
  ), numbered_dates as (
    select study_date,
      study_date - (row_number() over (order by study_date))::integer as island
    from all_activity_dates
  ), streaks as (
    select min(study_date) as started_on, max(study_date) as ended_on, count(*)::integer as days
    from numbered_dates group by island
  ), session_metrics as (
    select session.id, session.module_id, session.mode, session.status,
      session.started_at, session.completed_at, session.configuration, session.study_date,
      count(item.id) filter (where item.result is not null)::integer as answers,
      count(item.id) filter (where item.successful)::integer as successful,
      case
        when public.study_session_active_seconds(session.id) > 0
          or session.configuration->>'timingVersion' = '1'
          then public.study_session_active_seconds(session.id)
        when session.completed_at is not null
          then least(14400, greatest(0, extract(epoch from session.completed_at - session.started_at)::integer))
        else 0
      end as duration_seconds
    from eligible_sessions as session
    left join item_rows as item on item.session_id = session.id
    group by session.id, session.module_id, session.mode, session.status,
      session.started_at, session.completed_at, session.configuration, session.study_date
  ), weekly_session_metrics as (
    select session.id,
      timezone(timezone_name, session.started_at)::date as study_date,
      case
        when public.study_session_active_seconds(session.id) > 0
          or session.configuration->>'timingVersion' = '1'
          then public.study_session_active_seconds(session.id)
        when session.completed_at is not null
          then least(14400, greatest(0, extract(epoch from session.completed_at - session.started_at)::integer))
        else 0
      end as duration_seconds
    from public.study_sessions as session
    left join public.study_session_items as item
      on item.session_id = session.id and item.result is not null
    where session.user_id = (select auth.uid()) and session.trash_id is null
    group by session.id, session.started_at, session.completed_at
  ), bounded_sessions as (
    select session.* from session_metrics as session, params
    where params.cutoff is null or session.study_date >= params.cutoff
  ), previous_sessions as (
    select session.* from session_metrics as session, params
    where params.cutoff is not null
      and session.study_date < params.cutoff
      and session.study_date >= params.cutoff - range_days
  ), bounded_items as (
    select item.* from item_rows as item, params
    where params.cutoff is null or item.study_date >= params.cutoff
  ), first_date as (
    select case
      when range_days > 0 then (select cutoff from params)
      else coalesce((select min(study_date) from all_activity_dates), (select today from params))
    end as value
  ), calendar as (
    select generate_series(
      (select value from first_date), (select today from params), interval '1 day'
    )::date as day
  ), daily as (
    select calendar.day,
      count(distinct item.session_id)::integer as sessions,
      count(item.id)::integer as answers,
      count(item.id) filter (where item.successful)::integer as successful,
      coalesce((select sum(duration_seconds) from bounded_sessions where study_date = calendar.day), 0)::integer as duration_seconds
    from calendar
    left join bounded_items as item on item.study_date = calendar.day
    group by calendar.day
  ), areas as (
    select coalesce(item.chapter_id_snapshot::text, 'unassigned') as chapter_id,
      coalesce(item.chapter_title_snapshot, 'Nieprzypisane') as chapter_title,
      item.topic_id_snapshot::text as topic_id,
      item.topic_title_snapshot as topic_title,
      count(*)::integer as answers,
      count(*) filter (where item.successful)::integer as successful,
      max(item.answered_at) as last_studied_at
    from bounded_items as item
    group by item.chapter_id_snapshot, item.chapter_title_snapshot,
      item.topic_id_snapshot, item.topic_title_snapshot
  ), module_metrics as (
    select module.id, module.name,
      count(item.id)::integer as answers,
      count(item.id) filter (where item.successful)::integer as successful,
      max(item.answered_at) as last_studied_at
    from public.modules as module
    left join bounded_items as item on item.module_id = module.id
    where module.user_id = (select auth.uid()) and module.trash_id is null
    group by module.id, module.name, module.position
    order by module.position
  ), current_summary as (
    select count(*) filter (where status = 'completed')::integer as completed_sessions,
      coalesce(sum(answers), 0)::integer as answers,
      coalesce(sum(successful), 0)::integer as successful,
      coalesce(sum(duration_seconds), 0)::integer as duration_seconds
    from bounded_sessions
  ), previous_summary as (
    select coalesce(sum(answers), 0)::integer as answers,
      coalesce(sum(successful), 0)::integer as successful
    from previous_sessions
  ), week_progress as (
    select coalesce(sum(duration_seconds), 0)::integer as duration_seconds
    from weekly_session_metrics, params
    where study_date >= date_trunc('week', params.today)::date
      and study_date <= params.today
  ), busiest_day as (
    select day, answers from daily order by answers desc, day desc limit 1
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'completedSessions', current_summary.completed_sessions,
      'answers', current_summary.answers,
      'successful', current_summary.successful,
      'accuracy', case when current_summary.answers = 0 then 0 else round(current_summary.successful * 100.0 / current_summary.answers)::integer end,
      'previousAccuracy', case when previous_summary.answers = 0 then null else round(previous_summary.successful * 100.0 / previous_summary.answers)::integer end,
      'durationSeconds', current_summary.duration_seconds,
      'activeDays', (select count(*) from daily where answers > 0),
      'currentStreak', coalesce((select days from streaks, params where ended_on = (select max(study_date) from all_activity_dates) and ended_on >= params.today - 1), 0),
      'longestStreak', coalesce((select max(days) from streaks), 0)
    ),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'date', day, 'sessions', sessions, 'answers', answers,
      'successful', successful, 'durationSeconds', duration_seconds
    ) order by day) from daily), '[]'::jsonb),
    'sessionTrend', coalesce((select jsonb_agg(entry order by started_at) from (
      select jsonb_build_object(
        'id', id, 'date', started_at, 'mode', mode, 'answers', answers,
        'accuracy', case when answers = 0 then 0 else round(successful * 100.0 / answers)::integer end
      ) as entry, started_at from bounded_sessions
      where answers > 0 order by started_at desc limit 50
    ) trend), '[]'::jsonb),
    'areas', coalesce((select jsonb_agg(jsonb_build_object(
      'chapterId', chapter_id, 'chapterTitle', chapter_title,
      'topicId', topic_id, 'topicTitle', topic_title, 'answers', answers,
      'accuracy', round(successful * 100.0 / answers)::integer,
      'lastStudiedAt', last_studied_at
    ) order by (successful * 1.0 / answers), answers desc) from areas), '[]'::jsonb),
    'modules', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'answers', answers,
      'accuracy', case when answers = 0 then 0 else round(successful * 100.0 / answers)::integer end,
      'lastStudiedAt', last_studied_at
    )) from module_metrics), '[]'::jsonb),
    'recentSessions', coalesce((select jsonb_agg(entry order by started_at desc) from (
      select jsonb_build_object(
        'id', recent_session.id,
        'moduleId', recent_session.module_id,
        'mode', recent_session.mode,
        'status', recent_session.status,
        'moduleName', module.name,
        'startedAt', recent_session.started_at,
        'completedAt', recent_session.completed_at,
        'answers', recent_session.answers,
        'accuracy', case when recent_session.answers = 0 then 0 else round(recent_session.successful * 100.0 / recent_session.answers)::integer end,
        'durationSeconds', recent_session.duration_seconds
      ) as entry, recent_session.started_at
      from bounded_sessions as recent_session
      join public.modules as module on module.id = recent_session.module_id
      order by recent_session.started_at desc limit 5
    ) recent), '[]'::jsonb),
    'records', jsonb_build_object(
      'bestAccuracy', coalesce((select max(round(successful * 100.0 / answers)::integer) from bounded_sessions where answers >= 5), 0),
      'mostAnswersInDay', coalesce((select answers from busiest_day), 0),
      'mostActiveDate', (select day from busiest_day)
    ),
    'weeklyGoal', jsonb_build_object(
      'minutes', coalesce((select weekly_minutes from public.study_goals where user_id = (select auth.uid())), 150),
      'completedSeconds', (select duration_seconds from week_progress)
    )
  ) into result
  from current_summary cross join previous_summary;

  return result;
end;
$$;

-- The Today summary uses the same duration as history and statistics.
CREATE OR REPLACE FUNCTION "public"."get_today_dashboard"("timezone_name" "text" DEFAULT 'UTC'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare result jsonb;
begin
  if (select auth.uid()) is null
    or not exists (
      select 1 from pg_catalog.pg_timezone_names where name = timezone_name)
  then raise exception 'Nieprawidłowe parametry ekranu Dzisiaj.'; end if;

  with
  params as (
    select timezone(timezone_name, now())::date as today
  ),
  activity_dates as (
    select timezone(timezone_name, topic.first_completed_at)::date as day
    from public.topics as topic
    where topic.user_id = (select auth.uid())
      and topic.trash_id is null and topic.first_completed_at is not null
    union
    select timezone(timezone_name, item.answered_at)::date
    from public.study_session_items as item
    join public.study_sessions as session on session.id = item.session_id
      and session.user_id = item.user_id
    where item.user_id = (select auth.uid())
      and session.trash_id is null
      and session.mode in ('flashcards', 'test')
      and item.result is not null and item.answered_at is not null
  ),
  numbered_activity_dates as (
    select day, day - (row_number() over (order by day))::integer as island
    from activity_dates, params where day <= params.today
  ),
  activity_streaks as (
    select max(day) as ended_on, count(*)::integer as days
    from numbered_activity_dates group by island
  ),
  module_progress as (
    select module.id, module.name, module.slug, module.exam_date,
      module.is_pinned, module.position,
      count(topic.id)::integer as topics_count,
      count(topic.id) filter (where topic.completed)::integer
        as completed_topics_count
    from public.modules as module
    left join public.chapters as chapter
      on chapter.module_id = module.id
      and chapter.user_id = module.user_id
      and chapter.trash_id is null
    left join public.topics as topic
      on topic.chapter_id = chapter.id
      and topic.user_id = module.user_id
      and topic.trash_id is null
    where module.user_id = (select auth.uid())
      and module.trash_id is null
    group by module.id
  ),
  due_question_rows as (
    select question.id, question.content, module.id as module_id,
      module.name as module_name, module.slug as module_slug,
      chapter.title as chapter_title, topic.title as topic_title,
      timezone(timezone_name, coalesce(review.due_at, now()))::date as due_on,
      review.due_at,
      case
        when review.question_id is null or review.state = 'new' then 'new'
        when review.state in ('learning', 'relearning') then 'learning'
        when review.due_at < now() then 'overdue'
        else 'mastered'
      end as learning_status
    from public.questions as question
    join public.modules as module on module.id = question.module_id
      and module.user_id = question.user_id and module.trash_id is null
    left join public.chapters as chapter on chapter.id = question.chapter_id
      and chapter.trash_id is null
    left join public.topics as topic on topic.id = question.topic_id
      and topic.trash_id is null
    left join public.question_review_states as review
      on review.user_id = question.user_id and review.question_id = question.id
    cross join params
    where question.user_id = (select auth.uid()) and question.trash_id is null
      and (review.question_id is null or review.due_at <= now())
      and exists (select 1 from public.question_options as option
        where option.question_id = question.id
          and option.user_id = (select auth.uid()))
      and not exists (
        select 1 from public.study_task_deferrals as deferral
        where deferral.user_id = (select auth.uid())
          and deferral.task_type = 'question'
          and deferral.task_id = question.id
          and deferral.deferred_until > params.today
      )
  ),
  due_questions as (
    select * from due_question_rows
    order by due_at nulls first, id
    limit 8
  ),
  recommended_topics as (
    select topic.id, topic.title, topic.slug, chapter.title as chapter_title,
      chapter.slug as chapter_slug,
      module.id as module_id, module.name as module_name,
      module.slug as module_slug
    from public.topics as topic
    join public.chapters as chapter
      on chapter.id = topic.chapter_id
      and chapter.user_id = topic.user_id and chapter.trash_id is null
    join public.modules as module
      on module.id = chapter.module_id
      and module.user_id = topic.user_id and module.trash_id is null
    cross join params
    where topic.user_id = (select auth.uid())
      and topic.trash_id is null and not topic.completed
      and not exists (
        select 1 from public.study_task_deferrals as deferral
        where deferral.user_id = (select auth.uid())
          and deferral.task_type = 'topic'
          and deferral.task_id = topic.id
          and deferral.deferred_until > params.today
      )
    order by module.exam_date asc nulls last, module.is_pinned desc,
      module.position, chapter.position, topic.position, topic.id
    limit 5
  ),
  nearest_exam as (
    select module.* from module_progress as module, params
    where module.exam_date >= params.today
    order by module.exam_date, module.position, module.id
    limit 1
  ),
  weekly_progress as (
    select count(*)::integer as completed
    from public.topics as topic, params
    where topic.user_id = (select auth.uid())
      and topic.trash_id is null and topic.completed
      and timezone(timezone_name, topic.first_completed_at)::date
        >= date_trunc('week', params.today)::date
      and timezone(timezone_name, topic.first_completed_at)::date <= params.today
  ),
  recent_summary as (
    select session.id, session.completed_at,
      count(item.id) filter (where item.result is not null)::integer as answers,
      count(item.id) filter (
        where item.result in ('correct', 'remembered'))::integer as successful,
      public.study_session_active_seconds(session.id) as duration_seconds
    from public.study_sessions as session
    join public.study_session_items as item on item.session_id = session.id
    cross join params
    where session.user_id = (select auth.uid())
      and session.trash_id is null and session.status = 'completed'
      and timezone(timezone_name, session.completed_at)::date = params.today
    group by session.id
    order by session.completed_at desc
    limit 1
  ),
  session_target as (
    select module_id, module_name, module_slug from due_question_rows
    group by module_id, module_name, module_slug
    order by count(*) desc, module_name
    limit 1
  )
  select jsonb_build_object(
    'date', (select today from params),
    'combo', jsonb_build_object(
      'days', coalesce((select days from activity_streaks, params
        where ended_on >= params.today - 1
        order by ended_on desc limit 1), 0),
      'todayCompleted', exists (
        select 1 from activity_dates, params where day = params.today
      )
    ),
    'dueQuestionCount', (select count(*)::integer from due_question_rows),
    'dueQuestions', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'content', content, 'moduleId', module_id,
      'moduleName', module_name, 'moduleSlug', module_slug,
      'chapterTitle', chapter_title, 'topicTitle', topic_title,
      'dueOn', due_on, 'learningStatus', learning_status
    ) order by due_at nulls first, id) from due_questions), '[]'::jsonb),
    'recommendedTopics', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'title', title, 'topicSlug', slug,
      'chapterTitle', chapter_title, 'chapterSlug', chapter_slug,
      'moduleId', module_id, 'moduleName', module_name,
      'moduleSlug', module_slug
    )) from recommended_topics), '[]'::jsonb),
    'nearestExam', (select jsonb_build_object(
      'moduleId', id, 'moduleName', name, 'moduleSlug', slug,
      'examDate', exam_date, 'topicsCount', topics_count,
      'completedTopicsCount', completed_topics_count
    ) from nearest_exam),
    'weeklyGoal', jsonb_build_object(
      'target', coalesce((select weekly_topics from public.study_goals
        where user_id = (select auth.uid())), 5),
      'enabled', coalesce((select weekly_topics_enabled from public.study_goals
        where user_id = (select auth.uid())), true),
      'completed', (select completed from weekly_progress)
    ),
    'recentSummary', (select jsonb_build_object(
      'sessionId', id, 'completedAt', completed_at, 'answers', answers,
      'successful', successful, 'durationSeconds', duration_seconds
    ) from recent_summary),
    'sessionTarget', (select jsonb_build_object(
      'moduleId', module_id, 'moduleName', module_name,
      'moduleSlug', module_slug) from session_target),
    'modules', coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'examDate', exam_date
    ) order by name, id) from module_progress), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;
