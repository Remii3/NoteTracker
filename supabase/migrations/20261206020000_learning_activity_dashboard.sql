-- Consolidated statistics dashboard: persistent study days, answered-item totals,
-- completed-session charts, and bounded or all-time chart aggregation.

-- Activity is an immutable record, independent of the lifetime of its source.
create table public.learning_activity_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null,
  source_id uuid not null,
  kind text not null check (kind in ('topics','flashcards','tests')),
  event_at timestamptz not null,
  primary key(user_id, kind, source_id)
);
alter table public.learning_activity_log enable row level security;
create policy learning_activity_log_read on public.learning_activity_log for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.learning_activity_log from anon, authenticated;
grant select on public.learning_activity_log to authenticated;
create index learning_activity_log_days on public.learning_activity_log(user_id,module_id,event_at);

insert into public.learning_activity_log
select t.user_id,c.module_id,t.id,'topics',t.first_completed_at
from public.topics t join public.chapters c on c.id=t.chapter_id and c.user_id=t.user_id
where t.first_completed_at is not null
union all
select s.user_id,s.module_id,s.id,case when s.mode='flashcards' then 'flashcards' else 'tests' end,s.completed_at
from public.study_sessions s where s.status='completed' and s.completed_at is not null and s.mode in ('flashcards','test')
and exists(select 1 from public.study_session_items i where i.session_id=s.id and i.user_id=s.user_id and i.result is not null)
on conflict do nothing;


-- Count answered items, while retaining immutable session events for study days.
create table public.learning_answer_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null,
  session_id uuid not null,
  item_id uuid not null,
  correct boolean,
  kind text not null check (kind in ('flashcards','tests')),
  event_at timestamptz not null,
  primary key(user_id,item_id)
);
alter table public.learning_answer_log enable row level security;
create policy learning_answer_log_read on public.learning_answer_log for select to authenticated using (user_id=(select auth.uid()));
revoke all on public.learning_answer_log from anon,authenticated;
grant select on public.learning_answer_log to authenticated;
create index learning_answer_log_session on public.learning_answer_log(user_id,session_id);
insert into public.learning_answer_log(user_id,module_id,session_id,item_id,kind,event_at,correct)
select l.user_id,l.module_id,l.source_id,i.id,l.kind,l.event_at,case when l.kind='tests' then i.result='correct' else null end
from public.learning_activity_log l join public.study_session_items i on i.session_id=l.source_id and i.user_id=l.user_id
where l.kind in ('flashcards','tests') and i.result is not null
on conflict do nothing;

create schema if not exists private;

create or replace function private.record_learning_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare session_key uuid;
begin
  if tg_table_name = 'topics' then
    if new.first_completed_at is not null and new.trash_id is null then
      insert into public.learning_activity_log
      select new.user_id,c.module_id,new.id,'topics',new.first_completed_at
      from public.chapters c join public.modules m on m.id=c.module_id and m.user_id=c.user_id
      where c.id=new.chapter_id and c.user_id=new.user_id and c.trash_id is null and m.trash_id is null
      on conflict do nothing;
    end if;
  else
    if tg_table_name='study_sessions' then session_key := new.id; else session_key := new.session_id; end if;
    insert into public.learning_activity_log
    select s.user_id,s.module_id,s.id,case when s.mode='flashcards' then 'flashcards' else 'tests' end,s.completed_at
    from public.study_sessions s join public.modules m on m.id=s.module_id and m.user_id=s.user_id
    where s.id = session_key
      and s.status='completed' and s.completed_at is not null and s.mode in ('flashcards','test')
      and s.trash_id is null and m.trash_id is null
      and exists(select 1 from public.study_session_items i where i.session_id=s.id and i.user_id=s.user_id and i.result is not null)
    on conflict do nothing;
    insert into public.learning_answer_log(user_id,module_id,session_id,item_id,kind,event_at,correct)
    select l.user_id,l.module_id,l.source_id,i.id,l.kind,l.event_at,case when l.kind='tests' then i.result='correct' else null end
    from public.learning_activity_log l join public.study_session_items i
      on i.session_id=l.source_id and i.user_id=l.user_id
    where l.source_id=session_key and l.kind in ('flashcards','tests') and i.result is not null
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.record_learning_activity() from public,anon,authenticated;
create trigger record_topic_learning after insert or update on public.topics for each row execute function private.record_learning_activity();
create trigger record_session_learning after insert or update on public.study_sessions for each row execute function private.record_learning_activity();
create trigger record_session_item_learning after insert or update on public.study_session_items for each row execute function private.record_learning_activity();

create or replace function public.learning_activity_events()
returns table(event_at timestamptz,module_id uuid,kind text)
language sql stable security invoker set search_path = '' as $$
 select l.event_at,l.module_id,l.kind from public.learning_activity_log l where l.user_id=(select auth.uid());
$$;

-- Cards count answered items; chart buckets count completed sessions.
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
  ), chart_buckets as (
    select date_trunc(case when range_days in (7,30) then 'day' when range_days=90 then 'week' when range_days=0 and (select today from params) - coalesce((select min(day) from dates),(select today from params)) > 1096 then 'year' else 'month' end, day)::date as bucket,
      sum(topics)::integer as topics, sum(flashcard_sessions)::integer as flashcards, sum(test_sessions)::integer as tests
    from daily group by 1
  ), test_answers as (
    select timezone(timezone_name,a.event_at)::date as day,a.correct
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
    'material', jsonb_build_object(
      'topics', coalesce((select sum(topics) from chapters), 0),
      'completedTopics', coalesce((select sum(completed_topics) from chapters), 0),
      'chapters', (select count(*) from chapters),
      'completedChapters', (select count(*) from chapters where topics > 0 and completed_topics = topics)
    ),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'date', day, 'topics', topics, 'flashcards', flashcards, 'tests', tests,
      'flashcardSessions', flashcard_sessions, 'testSessions', test_sessions
    ) order by day) from daily), '[]'::jsonb),
    'chart', jsonb_build_object(
      'granularity', case when range_days in (7,30) then 'day' when range_days=90 then 'week' when range_days=0 and (select today from params) - coalesce((select min(day) from dates),(select today from params)) > 1096 then 'year' else 'month' end,
      'points', coalesce((select jsonb_agg(jsonb_build_object(
        'date', bucket, 'topics', topics, 'flashcards', flashcards, 'tests', tests
      ) order by bucket) from chart_buckets), '[]'::jsonb)
    ),
    'testResults', jsonb_build_object(
      'answered',(select count(*) from test_answers),
      'correct',(select count(*) from test_answers where correct),
      'percent',(select round(100.0 * count(*) filter(where correct) / nullif(count(*),0),1) from test_answers),
      'points',coalesce((select jsonb_agg(jsonb_build_object('date',bucket,'percent',percent) order by bucket) from test_buckets),'[]'::jsonb)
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
