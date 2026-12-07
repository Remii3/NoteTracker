begin;
create function pg_temp.assert_activity(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Assertion failed: %', message; end if; end; $$;

insert into auth.users(id) values ('60000000-0000-4000-8000-000000000001'), ('60000000-0000-4000-8000-000000000002');
insert into public.modules(id,user_id,name,position) values
('60000001-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Learning',1000),
('60000001-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000002','Other user',1000);
insert into public.chapters(id,user_id,module_id,slug,title,position) values
('60000002-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','60000001-0000-4000-8000-000000000001','chapter','Chapter',1000);
insert into public.topics(id,user_id,chapter_id,slug,title,position) values
('60000003-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','60000002-0000-4000-8000-000000000001','topic','Topic',1000);
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);

select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'streak' =
  '{"current":0,"longest":0,"todayActive":false}'::jsonb, 'Empty history has no streak');
update public.topics set completed=true;
update public.topics set completed=false;
update public.topics set completed=true;
select pg_temp.assert_activity((select count(*)=1 from public.learning_activity_events()), 'Repeated completion creates only one event');
alter table public.topics disable trigger sync_topic_first_completed_at;
update public.topics set first_completed_at = date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' - interval '1 day';
alter table public.topics enable trigger sync_topic_first_completed_at;
-- Move the immutable event only to arrange a historical test fixture.
update public.learning_activity_log set event_at=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' - interval '1 day' where kind='topics';
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'streak' =
  '{"current":1,"longest":1,"todayActive":false}'::jsonb, 'Yesterday keeps the streak alive');

insert into public.study_sessions(id,user_id,module_id,mode) values
('60000006-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','60000001-0000-4000-8000-000000000001','flashcards');
insert into public.study_session_items(user_id,session_id,position,question_snapshot,options_snapshot,result,answered_at)
values ('60000000-0000-4000-8000-000000000001','60000006-0000-4000-8000-000000000001',1,'Question','[]','forgotten',now());
select pg_temp.assert_activity((select count(*)=1 from public.learning_activity_events()), 'An unfinished session is not an event');
update public.study_sessions set status='completed', completed_at=now();
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'streak' =
  '{"current":2,"longest":2,"todayActive":true}'::jsonb, 'A completed flashcard session extends the topic streak despite a wrong answer');
insert into public.study_sessions(user_id,module_id,mode,status,completed_at)
values ('60000000-0000-4000-8000-000000000001','60000001-0000-4000-8000-000000000001','test','completed',now());
select pg_temp.assert_activity((select count(*)=2 from public.learning_activity_events()), 'An empty completed session is excluded');

-- Module regularity must not inherit another module's global goal activity.
insert into public.modules(id,user_id,name,position) values
('60000001-0000-4000-8000-000000000003',auth.uid(),'Inactive module',2000);
select pg_temp.assert_activity(
  public.get_learning_activity_statistics('60000001-0000-4000-8000-000000000003',90,'UTC')->'regularity'->'lastActive' = 'null'::jsonb,
  'Inactive module has no last activity');
select pg_temp.assert_activity(
  not exists(select 1 from jsonb_array_elements(public.get_learning_activity_statistics('60000001-0000-4000-8000-000000000003',90,'UTC')->'regularity'->'days') d where (d->>'active')::boolean),
  'Module days exclude activity from other modules');
select pg_temp.assert_activity(
  public.get_learning_activity_statistics('60000001-0000-4000-8000-000000000001',7,'UTC')->'regularity' =
  public.get_learning_activity_statistics('60000001-0000-4000-8000-000000000001',365,'UTC')->'regularity',
  'Module regularity is independent of the history range');

-- Seven study days in the previous calendar week achieve a seven-day goal once.
insert into public.study_sessions(user_id,module_id,mode,status,started_at,completed_at,configuration)
select '60000000-0000-4000-8000-000000000001','60000001-0000-4000-8000-000000000001','test','completed', d,d,'{"fixture":"week"}'
from generate_series(date_trunc('week',now() at time zone 'UTC') at time zone 'UTC' - interval '7 days',
 date_trunc('week',now() at time zone 'UTC') at time zone 'UTC' - interval '1 day', interval '1 day') d;
insert into public.study_session_items(user_id,session_id,position,question_snapshot,options_snapshot,result,answered_at)
select user_id,id,1,'Question','[]','incorrect',completed_at from public.study_sessions where configuration->>'fixture'='week';
set local role authenticated;
select public.save_learning_preferences(weekly_days=>7);
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,7,'UTC')->'goal'->'days')=7, 'Goal calendar always has seven days');
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,7,'UTC')->'chart'->'points')=7, 'Daily series includes zero-activity days');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,7,'UTC')->'streak'->>'longest')::int >= 7, 'Streak record is not cut off by the chart date range');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,7,'UTC')->'material'->>'topics')::int=1, 'Material is user-scoped');
do $$ begin
  begin
    perform public.save_learning_preferences(weekly_days=>8);
    raise exception 'Invalid goal accepted';
  exception when raise_exception then
    if SQLERRM='Invalid goal accepted' then raise; end if;
  end;
  begin
    perform public.get_learning_activity_statistics('60000001-0000-4000-8000-000000000002',7,'UTC');
    raise exception 'Other user module accepted';
  exception when raise_exception then
    if SQLERRM='Other user module accepted' then raise; end if;
  end;
end; $$;
reset role;

-- A session completed at UTC midnight belongs to the previous day in Honolulu.
update public.study_sessions set completed_at=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'
where id='60000006-0000-4000-8000-000000000001';
update public.learning_activity_log set event_at=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC' where source_id='60000006-0000-4000-8000-000000000001';
select pg_temp.assert_activity(
  exists(select 1 from jsonb_array_elements(public.get_learning_activity_statistics(null,7,'Pacific/Honolulu')->'chart'->'points') d
    where d->>'date'=((date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') at time zone 'Pacific/Honolulu')::date::text
    and (d->>'flashcards')::int=1), 'Completion dates use the requested timezone');
set local role anon;
do $$ begin
  perform public.get_learning_activity_statistics();
  raise exception 'Anonymous statistics accepted';
exception when insufficient_privilege then null; end; $$;

reset role;
select pg_temp.assert_activity(not (public.get_learning_activity_statistics(null,7,'UTC')->'goal' ? 'achievedWeeks'), 'Weekly goal has no historical achievement counter');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,180,'UTC')->'chart'->>'end')::date - (public.get_learning_activity_statistics(null,180,'UTC')->'chart'->>'start')::date + 1 between 181 and 184, 'Calendar-month range bounds are correct');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,270,'UTC')->'chart'->>'end')::date - (public.get_learning_activity_statistics(null,270,'UTC')->'chart'->>'start')::date + 1 between 273 and 276, 'Calendar-month range bounds are correct');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,365,'UTC')->'chart'->>'end')::date - (public.get_learning_activity_statistics(null,365,'UTC')->'chart'->>'start')::date + 1 between 365 and 366, 'Calendar-month range bounds are correct');
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,0,'UTC')->'chart'->>'granularity' = 'month', 'Short all-time history uses monthly buckets');


-- Multiple answers in one completed session count individually, without adding study days.
insert into public.study_session_items(user_id,session_id,position,question_snapshot,options_snapshot,result,answered_at)
values ('60000000-0000-4000-8000-000000000001','60000006-0000-4000-8000-000000000001',2,'Second card','[]','forgotten',now());
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,7,'UTC')->'summary'->>'flashcards')::integer=2, 'Flashcard activity counts answered cards instead of sessions');
update public.study_session_items set result=result where session_id='60000006-0000-4000-8000-000000000001';
select pg_temp.assert_activity((select count(*) from public.learning_answer_log where session_id='60000006-0000-4000-8000-000000000001')=2, 'Repeated answer updates do not duplicate counts');
insert into public.study_sessions(id,user_id,module_id,mode,status,completed_at)
values ('60000006-0000-4000-8000-000000000003',auth.uid(),'60000001-0000-4000-8000-000000000001','test','completed',now());
insert into public.study_session_items(user_id,session_id,position,question_snapshot,options_snapshot,result,answered_at)
select auth.uid(),'60000006-0000-4000-8000-000000000003',n,'Test question','[]',case when n<=2 then 'correct' else 'incorrect' end,now() from generate_series(1,3) n;
select pg_temp.assert_activity((select count(*) from public.learning_answer_log where session_id='60000006-0000-4000-8000-000000000003')=3, 'One test session records three answered questions');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,365,'UTC')->'summary'->>'tests')::integer=10, 'Test totals count questions instead of sessions');
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,7,'UTC')->'chart'->'points')=7, 'Week has seven daily chart points');
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,30,'UTC')->'chart'->'points')=30, 'Thirty days have daily chart points');
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,90,'UTC')->'chart'->'points') between 13 and 15, 'Three calendar months use weekly buckets');
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,365,'UTC')->'chart'->'points') between 12 and 13, 'Year uses monthly buckets');
select pg_temp.assert_activity((select sum((d->>'tests')::integer) from jsonb_array_elements(public.get_learning_activity_statistics(null,365,'UTC')->'chart'->'points') d)=8, 'Monthly chart counts completed test sessions');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,7,'UTC')->'summary'->>'flashcardSessions')::integer=1, 'Two answered flashcards belong to one completed session');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,365,'UTC')->'testResults'->>'answered')::integer=10, 'Test performance counts every answer');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,365,'UTC')->'testResults'->>'percent')::numeric=20, 'Percentage weights all answers, not session averages');
-- Global module snapshots are independent of history filters.
select pg_temp.assert_activity(
  public.get_learning_activity_statistics(null,7,'UTC')->'modules' =
  public.get_learning_activity_statistics(null,365,'UTC')->'modules',
  'Module progress does not change with the history range');
select pg_temp.assert_activity(
  jsonb_array_length(public.get_learning_activity_statistics(null,90,'UTC')->'modules')=2,
  'Module progress includes owned modules only, including empty modules');
select pg_temp.assert_activity(
  (select sum((m->>'answered')::integer) from jsonb_array_elements(public.get_learning_activity_statistics(null,365,'UTC')->'moduleResults') m)=10,
  'Module test results preserve all answer counts');
select pg_temp.assert_activity(
  (public.get_learning_activity_statistics(null,365,'UTC')->'moduleResults'->0->>'percent')::numeric=20,
  'Module test percentages weight answers rather than session averages');

create temporary table before_removal as select public.get_learning_activity_statistics(null,7,'UTC') as data;
update public.topics set completed=false;
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'streak' = (select data->'streak' from before_removal), 'Unchecking a topic preserves study days');
delete from public.study_sessions where user_id=auth.uid();
delete from public.topics where user_id=auth.uid();
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'streak' = (select data->'streak' from before_removal), 'Deleting all source activities preserves the streak');
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'goal' = (select data->'goal' from before_removal), 'Deleting sources preserves goal days');
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'summary' = (select data->'summary' from before_removal), 'Deleting sources preserves answered item counts');
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,7,'UTC')->'testResults' = (select data->'testResults' from before_removal), 'Test performance survives source deletion');
set local role authenticated;
do $$ begin
  insert into public.learning_activity_log(user_id,module_id,source_id,kind,event_at)
  values(auth.uid(),gen_random_uuid(),gen_random_uuid(),'topics',now());
  raise exception 'Direct activity insert accepted';
exception when insufficient_privilege then null; end; $$;
reset role;
insert into public.learning_activity_log(user_id,module_id,source_id,kind,event_at)
values(auth.uid(),'60000001-0000-4000-8000-000000000001',gen_random_uuid(),'topics',now()-interval '5 years');
select pg_temp.assert_activity(public.get_learning_activity_statistics(null,0,'UTC')->'chart'->>'granularity'='year', 'Long all-time history uses annual buckets');
select pg_temp.assert_activity(jsonb_array_length(public.get_learning_activity_statistics(null,0,'UTC')->'chart'->'points') between 5 and 6, 'All-time annual chart includes old history');

select pg_temp.assert_activity(not(public.get_learning_activity_statistics(null,0,'UTC') ? 'daily'), 'All-time payload contains totals and buckets, not daily history');
select pg_temp.assert_activity((public.get_learning_activity_statistics(null,0,'UTC')->'summary'->>'topics')::integer=2, 'All-time totals include the older activity');
select pg_temp.assert_activity(not exists(select 1 from jsonb_array_elements(public.get_learning_activity_statistics(null,90,'UTC')->'chart'->'points') p where (p->>'partial')::boolean is distinct from ((p->>'start')::date <> date_trunc('week',(p->>'start')::date)::date or (p->>'end')::date <> date_trunc('week',(p->>'end')::date)::date + 6)), 'Incomplete flags match actual clipped weekly dates');
select pg_temp.assert_activity(not exists(select 1 from jsonb_array_elements(public.get_learning_activity_statistics(null,90,'UTC')->'chart'->'points') p where (p->>'start')::date < (public.get_learning_activity_statistics(null,90,'UTC')->'chart'->>'start')::date or (p->>'end')::date > (public.get_learning_activity_statistics(null,90,'UTC')->'chart'->>'end')::date), 'Bucket labels stay within selected date bounds');
rollback;
