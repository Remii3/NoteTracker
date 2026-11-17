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
set local role authenticated;
select public.save_study_session_progress('10000006-0000-4000-8000-000000000000',
 '[{"id":"10000007-0000-4000-8000-000000000000","activeDurationMs":7500,"questionElapsedMs":2500,"answerRevealed":true}]');
select pg_temp.assert_true((select active_duration_ms = 7500 and question_elapsed_ms = 2500 and answer_revealed
  and result is null and active_duration_seconds = 7 from public.study_session_items
  where id = '10000007-0000-4000-8000-000000000000'), 'Unanswered time and reveal are persisted');
-- Duplicate and stale saves must never add time or undo a reveal.
select public.save_study_session_progress('10000006-0000-4000-8000-000000000000',
 '[{"id":"10000007-0000-4000-8000-000000000000","activeDurationMs":7500,"questionElapsedMs":2500,"answerRevealed":true}]');
select public.save_study_session_progress('10000006-0000-4000-8000-000000000000',
 '[{"id":"10000007-0000-4000-8000-000000000000","activeDurationMs":1000,"questionElapsedMs":1000,"answerRevealed":false}]');
select pg_temp.assert_true(public.study_session_active_seconds('10000006-0000-4000-8000-000000000000') = 7,
 'Duplicate checkpoints do not add time');
-- Another device resumes using the database checkpoint and advances it.
select public.save_study_session_progress('10000006-0000-4000-8000-000000000000',
 '[{"id":"10000007-0000-4000-8000-000000000000","activeDurationMs":12000,"questionElapsedMs":2500,"answerRevealed":true}]');
select pg_temp.assert_true(public.study_session_active_seconds('10000006-0000-4000-8000-000000000000') = 12,
 'A resumed session preserves previously saved time');
select pg_temp.assert_true((public.list_study_session_summaries('10000001-0000-4000-8000-000000000000')->'sessions'->0->>'activeDurationSeconds')::int = 12,
 'History uses persisted unanswered time');
select pg_temp.assert_true((public.get_study_statistics(null, 30, null, 'UTC')->'summary'->>'durationSeconds')::int = 12,
 'Statistics include the same unanswered time as history');
-- A different user cannot read or update this session.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000000', true);
select pg_temp.assert_true(public.study_session_active_seconds('10000006-0000-4000-8000-000000000000') = 0,
 'Session times remain private');
do $$ begin
  perform public.save_study_session_progress('10000006-0000-4000-8000-000000000000', '[]');
  raise exception 'Expected owner check';
exception when raise_exception then
  if sqlerrm = 'Expected owner check' then raise; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000000', true);
-- Aggregation must include every answer, even beyond the API limit of 1000.
insert into public.study_session_items(user_id,session_id,question_id,position,question_snapshot,options_snapshot,result)
select '10000000-0000-4000-8000-000000000000', '10000006-0000-4000-8000-000000000000',
  '10000004-0000-4000-8000-000000000000', n, 'Question', '[]', 'remembered'
from generate_series(2, 1002) n;
set local role authenticated;
select pg_temp.assert_true((public.list_study_session_summaries('10000001-0000-4000-8000-000000000000')->'sessions'->0->>'totalCount')::int = 1002
 and (public.list_study_session_summaries('10000001-0000-4000-8000-000000000000')->'sessions'->0->>'answeredCount')::int = 1001,
 'Summary aggregation is not truncated by the API row limit');
-- Session creation stores timer settings atomically, not in browser storage.
do $$ declare session_id uuid; begin
 session_id := public.create_question_study_session(
   '10000001-0000-4000-8000-000000000000', 'flashcards', 'all', question_timer_seconds => 17.5);
 perform pg_temp.assert_true((select (configuration->>'questionTimerSeconds')::numeric = 17.5
   from public.study_sessions where id = session_id), 'Timer configuration belongs to the session');
end $$;
rollback;
