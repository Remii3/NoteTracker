-- Save learning preferences atomically, scoped to the authenticated user.
create or replace function public.save_user_preferences(
  weekly_goal_enabled boolean default null,
  weekly_topics integer default null,
  desired_retention double precision default null
) returns void language plpgsql security invoker set search_path = '' as $$
declare current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if weekly_topics is not null and weekly_topics not between 1 and 1000 then
    raise exception 'Invalid weekly goal';
  end if;
  if desired_retention is not null and desired_retention not between 0.7 and 0.99 then
    raise exception 'Invalid retention';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('preferences:' || current_user_id::text, 0));
  insert into public.study_goals (user_id,weekly_topics_enabled,weekly_topics,updated_at)
  values (current_user_id,coalesce(weekly_goal_enabled,true),coalesce(weekly_topics,5),now())
  on conflict (user_id) do update set
    weekly_topics_enabled=coalesce(weekly_goal_enabled,public.study_goals.weekly_topics_enabled),
    weekly_topics=coalesce(save_user_preferences.weekly_topics,public.study_goals.weekly_topics),
    updated_at=excluded.updated_at;
  if desired_retention is not null then
    perform public.save_fsrs_profile(desired_retention, null);
  end if;
end;
$$;
revoke all on function public.save_user_preferences(boolean,integer,double precision) from public, anon;
grant execute on function public.save_user_preferences(boolean,integer,double precision) to authenticated;
