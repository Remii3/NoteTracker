-- Add current module progress and period-scoped module test results.
create or replace function public.get_learning_activity_statistics(
  target_module_id uuid default null,
  range_days integer default 90,
  timezone_name text default 'UTC'
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if range_days not in (0, 7, 30, 90, 180, 270, 365)
    or not exists (select 1 from pg_catalog.pg_timezone_names where name = timezone_name)
    or (target_module_id is not null and not exists (
      select 1 from public.modules where id = target_module_id and user_id = auth.uid() and trash_id is null
    )) then raise exception 'Nieprawidłowe filtry statystyk.'; end if;

  with params as (
    select timezone(timezone_name, now())::date as today,
      date_trunc('week', timezone(timezone_name, now()))::date as week_start
  ), all_events as materialized (
    select timezone(timezone_name, l.event_at)::date as day, l.module_id, l.kind,
      case when l.kind='topics' then 1 else
        (select count(*)::integer from public.learning_answer_log a where a.user_id=l.user_id and a.session_id=l.source_id)
      end as amount
    from public.learning_activity_log l
    where l.user_id=(select auth.uid()) and l.event_at <= now()
  ), events as (
    select * from all_events where target_module_id is null or module_id = target_module_id
  ), dates as (
    select distinct day from events
  ), numbered as (
    select day, day - (row_number() over(order by day))::integer as island from dates
  ), streaks as (
    select min(day) as first_day, max(day) as last_day, count(*)::integer as days
    from numbered group by island
  ), calendar as (
    select generate_series(
      case when range_days = 0 then coalesce((select min(day) from dates),p.today)
        when range_days = 7 then p.today - 6
        when range_days = 30 then p.today - 29
        else (p.today - make_interval(months => case range_days
          when 90 then 3 when 180 then 6 when 270 then 9 else 12 end))::date + 1 end, p.today, interval '1 day')::date as day
    from params p
  ), daily as (
    select c.day,
      count(*) filter(where e.kind = 'topics')::integer as topics,
      coalesce(sum(e.amount) filter(where e.kind = 'flashcards'),0)::integer as flashcards,
      coalesce(sum(e.amount) filter(where e.kind = 'tests'),0)::integer as tests,
      count(*) filter(where e.kind='flashcards')::integer as flashcard_sessions,
      count(*) filter(where e.kind='tests')::integer as test_sessions
    from calendar c left join events e on e.day = c.day group by c.day
  ), bounds as (
    select min(day) as first_day,max(day) as last_day,case when range_days in (7,30) then 'day' when range_days=90 then 'week' when range_days=0 and (select today from params) - coalesce((select min(day) from dates),(select today from params)) > 1096 then 'year' else 'month' end as granularity from calendar
  ), bucket_periods as (
    select bucket,greatest(bucket,b.first_day) as first_day,
      least((bucket + ('1 ' || b.granularity)::interval)::date - 1,b.last_day) as last_day,
      bucket < b.first_day or (bucket + ('1 ' || b.granularity)::interval)::date - 1 > b.last_day as partial
    from (select distinct date_trunc((select granularity from bounds),day)::date as bucket from daily) periods cross join bounds b
  ), chart_buckets as (
    select date_trunc(case when range_days in (7,30) then 'day' when range_days=90 then 'week' when range_days=0 and (select today from params) - coalesce((select min(day) from dates),(select today from params)) > 1096 then 'year' else 'month' end, day)::date as bucket,
      sum(topics)::integer as topics, sum(flashcard_sessions)::integer as flashcards, sum(test_sessions)::integer as tests
    from daily group by 1
  ), test_answers as (
    select timezone(timezone_name,a.event_at)::date as day,a.module_id,a.session_id,a.correct
    from public.learning_answer_log a
    where a.user_id=(select auth.uid()) and a.kind='tests' and a.correct is not null
      and a.event_at <= now() and (target_module_id is null or a.module_id=target_module_id)
      and timezone(timezone_name,a.event_at)::date between (select min(day) from calendar) and (select today from params)
  ), test_buckets as (
    select date_trunc(case when range_days in (7,30) then 'day' when range_days=90 then 'week' when range_days=0 and (select today from params) - coalesce((select min(day) from dates),(select today from params)) > 1096 then 'year' else 'month' end,day)::date as bucket,
      round(100.0 * count(*) filter(where correct) / nullif(count(*),0),1) as percent
    from test_answers group by 1
  ), goal as (
    select coalesce((select weekly_days from public.study_goals where user_id = auth.uid()), 3) as target,
      coalesce((select weekly_topics_enabled from public.study_goals where user_id = auth.uid()), true) as enabled
  ), global_days as (
    select distinct day from all_events
  ), chapters as (
    select c.id, c.module_id, count(t.id)::integer as topics,
      count(t.id) filter(where t.completed)::integer as completed_topics
    from public.chapters c
    join public.modules m on m.id = c.module_id and m.user_id = c.user_id and m.trash_id is null
    left join public.topics t on t.chapter_id = c.id and t.user_id = c.user_id and t.trash_id is null
    where c.user_id = auth.uid() and c.trash_id is null
      and (target_module_id is null or c.module_id = target_module_id)
    group by c.id, c.module_id
  )
  select jsonb_build_object(
    'modules', case when target_module_id is null then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',m.id,'name',m.name,
        'topics',coalesce(c.topics,0),'completedTopics',coalesce(c.completed_topics,0)
      ) order by m.position,m.id)
      from public.modules m
      left join (select module_id,sum(topics) as topics,sum(completed_topics) as completed_topics
        from chapters group by module_id) c on c.module_id=m.id
      where m.user_id=auth.uid() and m.trash_id is null
    ),'[]'::jsonb) else '[]'::jsonb end,
    'moduleResults', case when target_module_id is null then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',m.id,'name',m.name,'answered',r.answered,'correct',r.correct,'percent',r.percent
      ) order by m.position,m.id)
      from (
        select module_id,count(*) as answered,count(*) filter(where correct) as correct,
          round(100.0 * count(*) filter(where correct) / nullif(count(*),0),1) as percent
        from test_answers group by module_id
      ) r join public.modules m on m.id=r.module_id and m.user_id=auth.uid() and m.trash_id is null
    ),'[]'::jsonb) else '[]'::jsonb end,
    'material', jsonb_build_object(
      'topics', coalesce((select sum(topics) from chapters), 0),
      'completedTopics', coalesce((select sum(completed_topics) from chapters), 0),
      'chapters', (select count(*) from chapters),
      'completedChapters', (select count(*) from chapters where topics > 0 and completed_topics = topics)
    ),
    'summary', jsonb_build_object(
      'topics',(select coalesce(sum(topics),0) from daily),
      'flashcards',(select coalesce(sum(flashcards),0) from daily),
      'tests',(select coalesce(sum(tests),0) from daily),
      'flashcardSessions',(select coalesce(sum(flashcard_sessions),0) from daily),
      'testSessions',(select coalesce(sum(test_sessions),0) from daily),
      'activeDays',(select count(*) from dates where day between (select first_day from bounds) and (select last_day from bounds))
    ),
    'chart', jsonb_build_object(
      'start',(select first_day from bounds),'end',(select last_day from bounds),
      'granularity',(select granularity from bounds),
      'points', coalesce((select jsonb_agg(jsonb_build_object(
        'date',p.first_day,'start',p.first_day,'end',p.last_day,'partial',p.partial,
        'topics',b.topics,'flashcards',b.flashcards,'tests',b.tests
      ) order by b.bucket) from chart_buckets b join bucket_periods p using(bucket)), '[]'::jsonb)
    ),
    'testResults', jsonb_build_object(
      'completedTests',(select count(distinct session_id) from test_answers),
      'bestPercent',(select max(percent) from (
        select 100.0 * count(*) filter(where correct) / nullif(count(*),0) as percent
        from test_answers group by session_id
      ) session_results),
      'answered',(select count(*) from test_answers),
      'correct',(select count(*) from test_answers where correct),
      'percent',(select round(100.0 * count(*) filter(where correct) / nullif(count(*),0),1) from test_answers),
      'granularity',(select granularity from bounds),
      'start',(select first_day from bounds),'end',(select last_day from bounds),
      'points',coalesce((select jsonb_agg(jsonb_build_object('date',p.first_day,'start',p.first_day,'end',p.last_day,'partial',p.partial,'percent',b.percent) order by b.bucket) from test_buckets b join bucket_periods p using(bucket)),'[]'::jsonb)
    ),
    'regularity', jsonb_build_object(
      'lastActive', (select max(day) from dates),
      'days', (select jsonb_agg(jsonb_build_object(
        'date', d::date, 'active', exists(select 1 from dates where day = d::date)
      ) order by d) from params, generate_series(week_start, week_start + 6, interval '1 day') d)
    ),
    'week', jsonb_build_object(
      'topics', (select count(*) from events, params where day between week_start and today and kind = 'topics'),
      'flashcards', (select coalesce(sum(amount),0) from events, params where day between week_start and today and kind = 'flashcards'),
      'tests', (select coalesce(sum(amount),0) from events, params where day between week_start and today and kind = 'tests'),
      'activeDays', (select count(*) from dates, params where day between week_start and today)
    ),
    'streak', jsonb_build_object(
      'current', coalesce((select max(days) from streaks, params where last_day >= today - 1), 0),
      'longest', coalesce((select max(days) from streaks), 0),
      'todayActive', exists(select 1 from dates, params where day = today)
    ),
    'goal', jsonb_build_object(
      'enabled', g.enabled, 'target', g.target,
      'completed', (select count(*) from global_days, params where day between week_start and today),
      'days', (select jsonb_agg(jsonb_build_object(
        'date', d::date, 'active', exists(select 1 from global_days where day = d::date)
      ) order by d) from params, generate_series(week_start, week_start + 6, interval '1 day') d)
    )
  ) into result from goal g;
  return result;
end;
$$;
revoke all on function public.get_learning_activity_statistics(uuid, integer, text) from public, anon;
grant execute on function public.get_learning_activity_statistics(uuid, integer, text) to authenticated;
