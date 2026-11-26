-- Durable outbox: failed R2 deletion is retried without risking restored images.
create table public.trash_image_deletions (
  storage_key text primary key,
  trash_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.trash_image_deletions enable row level security;
revoke all on public.trash_image_deletions from public, anon, authenticated;
grant select, delete on public.trash_image_deletions to service_role;
create index trash_image_deletions_created_idx on public.trash_image_deletions(created_at, storage_key);
create index trash_image_deletions_trash_idx on public.trash_image_deletions(trash_id);

CREATE OR REPLACE FUNCTION "private"."purge_trash_item"("target_trash_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  owner_id uuid;
begin
  select trash.user_id
  into owner_id
  from public.trash_items as trash
  where trash.id = target_trash_id
  for update;

  if owner_id is null
     or (
       (select auth.uid()) is distinct from owner_id
       and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     ) then
    raise exception 'Nie znaleziono elementu w koszu.';
  end if;

  -- The row lock also serializes restore_trash_node. Capture the keys and
  -- remove metadata atomically before any external R2 operation can start.
  insert into public.trash_image_deletions(storage_key, trash_id)
    select storage_key, target_trash_id from public.topic_images
    where trash_id = target_trash_id and user_id = owner_id
    on conflict (storage_key) do nothing;

  delete from public.topic_images where trash_id = target_trash_id and user_id = owner_id;
  delete from public.questions where trash_id = target_trash_id and user_id = owner_id;
  delete from public.study_sessions where trash_id = target_trash_id and user_id = owner_id;
  delete from public.topics where trash_id = target_trash_id and user_id = owner_id;
  delete from public.chapters where trash_id = target_trash_id and user_id = owner_id;
  delete from public.modules where trash_id = target_trash_id and user_id = owner_id;
  delete from public.trash_items where id = target_trash_id and user_id = owner_id;

  delete from public.trash_items as trash
  where trash.user_id = owner_id
    and not exists (select 1 from public.modules as module where module.trash_id = trash.id)
    and not exists (select 1 from public.chapters as chapter where chapter.trash_id = trash.id)
    and not exists (select 1 from public.topics as topic where topic.trash_id = trash.id)
    and not exists (select 1 from public.topic_images as image where image.trash_id = trash.id)
    and not exists (select 1 from public.questions as question where question.trash_id = trash.id)
    and not exists (select 1 from public.study_sessions as session where session.trash_id = trash.id);
end;
$$;

create function public.complete_trash_image_deletions(deleted_keys text[])
returns void language sql security invoker set search_path = '' as $$
  delete from public.trash_image_deletions where storage_key = any(deleted_keys);
$$;
revoke all on function public.complete_trash_image_deletions(text[]) from public, anon, authenticated;
grant execute on function public.complete_trash_image_deletions(text[]) to service_role;
