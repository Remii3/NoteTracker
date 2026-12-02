begin;
create function pg_temp.assert_preferences(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%',message; end if; end; $$;
insert into auth.users(id) values ('50000000-0000-4000-8000-000000000001'),('50000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.save_user_preferences(weekly_goal_enabled => true,weekly_topics => 12,desired_retention => 0.93);
select pg_temp.assert_preferences((select desired_retention=0.93 from public.fsrs_profiles where user_id=auth.uid()),'Retention was not saved');
select public.save_user_preferences(weekly_topics => 15);
select pg_temp.assert_preferences((select weekly_topics_enabled from public.study_goals where user_id=auth.uid()),'Partial save changed goal enabled flag');
do $$ begin
  begin
    perform public.save_user_preferences(weekly_topics => 99, desired_retention => 0.1);
    raise exception 'Invalid retention accepted';
  exception when raise_exception then
    if SQLERRM='Invalid retention accepted' then raise; end if;
  end;
  perform pg_temp.assert_preferences((select weekly_topics=15 from public.study_goals where user_id=auth.uid()),'Failed save changed the goal');
end; $$;
-- Force the second part of a save to fail in this isolated rollback-only test.
reset role;
create function pg_temp.reject_profile() returns trigger language plpgsql as $$ begin raise exception 'Test profile failure'; end; $$;
create trigger reject_profile before update on public.fsrs_profiles for each row execute function pg_temp.reject_profile();
set local role authenticated;
do $$ begin
  begin
    perform public.save_user_preferences(weekly_topics => 99,desired_retention => 0.94);
  exception when raise_exception then
    if SQLERRM <> 'Test profile failure' then raise; end if;
  end;
  perform pg_temp.assert_preferences((select weekly_topics=15 from public.study_goals where user_id=auth.uid()),'Profile failure left a partial save');
end; $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);
select public.save_user_preferences(weekly_topics => 4);
select pg_temp.assert_preferences((select weekly_topics=4 from public.study_goals where user_id=auth.uid()),'Second user settings not independent');
reset role;
set local role anon;
do $$ begin
  perform public.save_user_preferences(weekly_topics => 9);
  raise exception 'Anonymous preferences save accepted';
exception when insufficient_privilege then null; end; $$;
rollback;
