-- Shared daily combo: topic completion, flashcard review, or test answer.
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
      coalesce(sum(item.active_duration_seconds), 0)::integer as duration_seconds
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
