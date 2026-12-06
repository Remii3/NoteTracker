-- Days of learning are independent of test scores and individual answer ratings.
alter table public.study_goals add column weekly_days integer not null default 3
  check (weekly_days between 1 and 7);

create or replace function public.save_learning_preferences(
  weekly_goal_enabled boolean default null,
  weekly_days integer default null,
  desired_retention double precision default null
) returns void language plpgsql security invoker set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if weekly_days is not null and weekly_days not between 1 and 7 then
    raise exception 'Cel musi wynosić od 1 do 7 dni.';
  end if;
  if desired_retention is not null and desired_retention not between 0.7 and 0.99 then
    raise exception 'Invalid retention';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('preferences:' || uid::text, 0));
  insert into public.study_goals(user_id, weekly_topics_enabled, weekly_days, updated_at)
  values(uid, coalesce(weekly_goal_enabled, true), coalesce(weekly_days, 3), now())
  on conflict (user_id) do update set
    weekly_topics_enabled = coalesce(weekly_goal_enabled, public.study_goals.weekly_topics_enabled),
    weekly_days = coalesce(save_learning_preferences.weekly_days, public.study_goals.weekly_days),
    updated_at = excluded.updated_at;
  if desired_retention is not null then
    perform public.save_fsrs_profile(desired_retention, null);
  end if;
end;
$$;
revoke all on function public.save_learning_preferences(boolean, integer, double precision) from public, anon;
grant execute on function public.save_learning_preferences(boolean, integer, double precision) to authenticated;

create or replace function public.learning_activity_events()
returns table(event_at timestamptz, module_id uuid, kind text)
language sql stable security invoker set search_path = '' as $$
  select t.first_completed_at, c.module_id, 'topics'::text
  from public.topics t
  join public.chapters c on c.id = t.chapter_id and c.user_id = t.user_id and c.trash_id is null
  join public.modules m on m.id = c.module_id and m.user_id = t.user_id and m.trash_id is null
  where t.user_id = (select auth.uid()) and t.trash_id is null and t.first_completed_at is not null
  union all
  select s.completed_at, s.module_id,
    case when s.mode = 'flashcards' then 'flashcards' else 'tests' end
  from public.study_sessions s
  join public.modules m on m.id = s.module_id and m.user_id = s.user_id and m.trash_id is null
  where s.user_id = (select auth.uid()) and s.trash_id is null
    and s.status = 'completed' and s.completed_at is not null
    and s.mode in ('flashcards', 'test')
    and exists (select 1 from public.study_session_items i
      where i.session_id = s.id and i.user_id = s.user_id and i.result is not null);
$$;
revoke all on function public.learning_activity_events() from public, anon;
grant execute on function public.learning_activity_events() to authenticated;

create or replace function public.get_learning_activity_statistics(
  target_module_id uuid default null,
  range_days integer default 30,
  timezone_name text default 'UTC'
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if range_days not in (0, 7, 30, 90)
    or not exists (select 1 from pg_catalog.pg_timezone_names where name = timezone_name)
    or (target_module_id is not null and not exists (
      select 1 from public.modules where id = target_module_id and user_id = auth.uid() and trash_id is null
    )) then raise exception 'Nieprawidłowe filtry statystyk.'; end if;

  with params as (
    select timezone(timezone_name, now())::date as today,
      date_trunc('week', timezone(timezone_name, now()))::date as week_start
  ), all_events as materialized (
    select timezone(timezone_name, event_at)::date as day, module_id, kind
    from public.learning_activity_events()
    where event_at <= now()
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
      case when range_days = 0 then coalesce((select min(day) from dates), p.today)
        else p.today - (range_days - 1) end, p.today, interval '1 day')::date as day
    from params p
  ), daily as (
    select c.day,
      count(*) filter(where e.kind = 'topics')::integer as topics,
      count(*) filter(where e.kind = 'flashcards')::integer as flashcards,
      count(*) filter(where e.kind = 'tests')::integer as tests
    from calendar c left join events e on e.day = c.day group by c.day
  ), goal as (
    select coalesce((select weekly_days from public.study_goals where user_id = auth.uid()), 3) as target,
      coalesce((select weekly_topics_enabled from public.study_goals where user_id = auth.uid()), true) as enabled
  ), global_days as (
    select distinct day from all_events
  ), weeks as (
    select date_trunc('week', day)::date as week_start, count(*)::integer as days
    from global_days group by 1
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
    'material', jsonb_build_object(
      'topics', coalesce((select sum(topics) from chapters), 0),
      'completedTopics', coalesce((select sum(completed_topics) from chapters), 0),
      'chapters', (select count(*) from chapters),
      'completedChapters', (select count(*) from chapters where topics > 0 and completed_topics = topics)
    ),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'date', day, 'topics', topics, 'flashcards', flashcards, 'tests', tests
    ) order by day) from daily), '[]'::jsonb),
    'week', jsonb_build_object(
      'topics', (select count(*) from events, params where day between week_start and today and kind = 'topics'),
      'flashcards', (select count(*) from events, params where day between week_start and today and kind = 'flashcards'),
      'tests', (select count(*) from events, params where day between week_start and today and kind = 'tests'),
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
      'achievedWeeks', (select count(*) from weeks where days >= g.target),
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
