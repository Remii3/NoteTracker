-- Integration tests run against the freshly restored application schema.
-- Fixtures and all test changes are rolled back, including on Supabase.
begin;
create function pg_temp.assert_true(ok boolean, message text) returns void
language plpgsql as $$ begin
  if ok is distinct from true then raise exception 'Assertion failed: %', message; end if;
end; $$;

insert into auth.users(id) values ('10000000-0000-4000-8000-000000000000');
insert into public.modules(id,user_id,name,position) values ('10000001-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','Module 1',1000);
insert into public.chapters(id,user_id,module_id,slug,title,position) values ('10000002-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','10000001-0000-4000-8000-000000000000','chapter','Chapter',1000);
insert into public.topics(id,user_id,chapter_id,slug,title,position) values ('10000003-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','10000002-0000-4000-8000-000000000000','topic','Topic',1000);
insert into public.questions(id,user_id,module_id,chapter_id,topic_id,content) values ('10000004-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','10000001-0000-4000-8000-000000000000','10000002-0000-4000-8000-000000000000','10000003-0000-4000-8000-000000000000','Question');
insert into public.question_options(id,user_id,question_id,content,is_correct,position) values ('10000005-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','10000004-0000-4000-8000-000000000000','Answer',true,1);
insert into public.study_sessions(id,user_id,module_id,mode) values ('10000006-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','10000001-0000-4000-8000-000000000000','flashcards');
insert into public.study_session_items(id,user_id,session_id,question_id,position,question_snapshot,options_snapshot)
 values ('10000007-0000-4000-8000-000000000000','10000000-0000-4000-8000-000000000000','10000006-0000-4000-8000-000000000000','10000004-0000-4000-8000-000000000000',1,'Question','[]');

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000000', true);
select pg_temp.assert_true(public.get_today_dashboard('UTC')->'combo' =
  '{"days":0,"todayCompleted":false}'::jsonb, 'No activity gives zero combo');

-- A first topic completion qualifies; repeating it preserves the first date.
update public.topics set completed = true;
select pg_temp.assert_true(public.get_today_dashboard('UTC')->'combo' =
  '{"days":1,"todayCompleted":true}'::jsonb, 'Topic completion qualifies');
update public.topics set completed = false;
update public.topics set completed = true;
select pg_temp.assert_true((public.get_today_dashboard('UTC')->'combo'->>'days')::int = 1,
  'Repeated topic completion counts only once');

-- Position the historical completion independently of the completion trigger.
alter table public.topics disable trigger sync_topic_first_completed_at;
update public.topics set first_completed_at = date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '1 day';
alter table public.topics enable trigger sync_topic_first_completed_at;
select pg_temp.assert_true(public.get_today_dashboard('UTC')->'combo' =
  '{"days":1,"todayCompleted":false}'::jsonb, 'Yesterday remains visible');

update public.study_session_items set result = 'forgotten', answered_at = now();
select pg_temp.assert_true(public.get_today_dashboard('UTC')->'combo' =
  '{"days":2,"todayCompleted":true}'::jsonb, 'Incorrect flashcard answer extends topic streak');
update public.study_sessions set mode = 'test';
update public.study_session_items set result = 'incorrect';
select pg_temp.assert_true((public.get_today_dashboard('UTC')->'combo'->>'days')::int = 2,
  'Incorrect test answer qualifies without completing session');

alter table public.topics disable trigger sync_topic_first_completed_at;
update public.topics set first_completed_at = now();
alter table public.topics enable trigger sync_topic_first_completed_at;
select pg_temp.assert_true((public.get_today_dashboard('UTC')->'combo'->>'days')::int = 1,
  'Topic and test on same day count once');

alter table public.topics disable trigger sync_topic_first_completed_at;
update public.topics set first_completed_at = null;
alter table public.topics enable trigger sync_topic_first_completed_at;
update public.study_session_items set answered_at = now() - interval '2 days';
select pg_temp.assert_true(public.get_today_dashboard('UTC')->'combo' =
  '{"days":0,"todayCompleted":false}'::jsonb, 'A missed calendar day breaks combo');
update public.study_session_items set answered_at = now();
select pg_temp.assert_true((public.get_today_dashboard('UTC')->'combo'->>'days')::int = 1,
  'Activity restarts broken combo at one');

-- UTC midnight belongs to the previous day in Honolulu, exercising date conversion.
update public.study_session_items set answered_at = date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
select pg_temp.assert_true(
  (public.get_today_dashboard('Pacific/Honolulu')->'combo'->>'todayCompleted')::boolean =
    (((date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') at time zone 'Pacific/Honolulu')::date =
      (now() at time zone 'Pacific/Honolulu')::date),
  'Activity dates use user timezone');
rollback;
