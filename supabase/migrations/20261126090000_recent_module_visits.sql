-- Store only visit order; names and progress are read from current module data.
create table public.module_visits (
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  visited_at timestamptz not null default clock_timestamp(),
  primary key (user_id, module_id)
);
alter table public.module_visits enable row level security;
revoke all on public.module_visits from public, anon, authenticated;
grant select, insert, update, delete on public.module_visits to authenticated;
create policy module_visits_select on public.module_visits for select
  to authenticated using (user_id = (select auth.uid()));
create policy module_visits_insert on public.module_visits for insert
  to authenticated with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.modules m where m.id = module_id
        and m.user_id = (select auth.uid()) and m.trash_id is null
    )
  );
create policy module_visits_update on public.module_visits for update
  to authenticated using (user_id = (select auth.uid())) with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.modules m where m.id = module_id
        and m.user_id = (select auth.uid()) and m.trash_id is null
    )
  );
create policy module_visits_delete on public.module_visits for delete
  to authenticated using (user_id = (select auth.uid()));

create function public.record_module_visit(target_module_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  -- Serialize visits from multiple devices before trimming the history.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(current_user_id::text, 0));
  perform 1 from public.modules
    where id = target_module_id and user_id = current_user_id and trash_id is null
    for share;
  if not found then
    raise exception 'Module unavailable' using errcode = '42501';
  end if;
  insert into public.module_visits (user_id, module_id, visited_at)
    values (current_user_id, target_module_id, clock_timestamp())
    on conflict (user_id, module_id) do update set visited_at = excluded.visited_at;
  delete from public.module_visits
    where user_id = current_user_id and module_id in (
      select module_id from public.module_visits where user_id = current_user_id
        order by visited_at desc, module_id offset 3
    );
end;
$$;

create function public.get_recent_modules()
returns table (id uuid, slug text, name text, progress integer)
language sql stable security invoker set search_path = '' as $$
  select m.id, m.slug, m.name,
    case when m.topics_count > 0 then
      least(100, greatest(0, round(100.0 * m.completed_topics_count / m.topics_count)))::integer
    else 0 end
  from public.module_visits v
  join public.get_module_summaries() m on m.id = v.module_id
  where v.user_id = (select auth.uid())
  order by v.visited_at desc, v.module_id
  limit 3;
$$;
revoke all on function public.record_module_visit(uuid) from public, anon;
revoke all on function public.get_recent_modules() from public, anon;
grant execute on function public.record_module_visit(uuid) to authenticated;
grant execute on function public.get_recent_modules() to authenticated;
