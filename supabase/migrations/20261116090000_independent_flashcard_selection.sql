-- Last explicit flashcard rating; test answers never affect this category.
create or replace view public.question_bank_with_rating
with (security_invoker = true) as
select q.*, coalesce(last_review.rating, 0)::integer as last_flashcard_rating
from public.questions q
left join lateral (
  select l.rating
  from public.question_review_logs l
  join public.study_sessions s on s.id = l.session_id
  where l.question_id = q.id and l.user_id = (select auth.uid())
    and s.user_id = (select auth.uid()) and s.mode = 'flashcards'
  order by l.reviewed_at desc, l.id desc limit 1
) last_review on true;
grant select on public.question_bank_with_rating to authenticated, service_role;

create or replace function public.filtered_flashcard_count(
  target_module_id uuid, selected_chapter_id uuid default null,
  selected_topic_id uuid default null, only_unassigned boolean default false,
  selected_ratings integer[] default '{}', selected_question_ids uuid[] default null
) returns integer language sql stable security invoker set search_path = '' as $$
  select count(*)::integer from public.question_bank_with_rating q
  where q.user_id = (select auth.uid()) and q.module_id = target_module_id and q.trash_id is null
    and (selected_topic_id is null or q.topic_id = selected_topic_id)
    and (selected_chapter_id is null or q.chapter_id = selected_chapter_id)
    and (not only_unassigned or (q.chapter_id is null and q.topic_id is null))
    and (coalesce(cardinality(selected_ratings), 0) = 0 or q.last_flashcard_rating = any(selected_ratings))
    and (selected_question_ids is null or q.id = any(selected_question_ids))
    and exists (select 1 from public.question_options o where o.question_id = q.id and o.user_id = (select auth.uid()) and o.is_correct);
$$;
revoke all on function public.filtered_flashcard_count(uuid, uuid, uuid, boolean, integer[], uuid[]) from public, anon;
grant execute on function public.filtered_flashcard_count(uuid, uuid, uuid, boolean, integer[], uuid[]) to authenticated, service_role;

create or replace function public.create_filtered_flashcard_session(
  target_module_id uuid,
  study_mode text,
  scope_mode text,
  selected_chapter_id uuid default null,
  selected_topic_id uuid default null,
  random_chapter_count integer default 3,
  requested_question_count integer default 20,
  hide_flashcard_options boolean default false,
  selected_ratings integer[] default '{}',
  selected_question_ids uuid[] default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_id uuid;
  inserted_count integer;
begin
  if study_mode <> 'flashcards'
    or scope_mode not in ('chapter', 'topic', 'all', 'random_chapters', 'unassigned')
    or not exists (
      select 1
      from public.modules
      where id = target_module_id
        and user_id = (select auth.uid())
        and trash_id is null
    )
  then
    raise exception 'Nieprawidłowa konfiguracja sesji.';
  end if;

  insert into public.study_sessions (user_id, module_id, mode, configuration)
  values (
    (select auth.uid()),
    target_module_id,
    study_mode,
    pg_catalog.jsonb_build_object(
      'scope', case when selected_question_ids is not null then 'selected' else scope_mode end,
      'ratings', to_jsonb(selected_ratings),
      'questionIds', to_jsonb(selected_question_ids),
      'chapterId', selected_chapter_id,
      'topicId', selected_topic_id,
      'hideFlashcardOptions',
        study_mode = 'flashcards' and coalesce(hide_flashcard_options, false)
    )
  )
  returning id into created_id;

  with random_chapters as materialized (
    select chapter.id
    from public.chapters as chapter
    where chapter.user_id = (select auth.uid())
      and chapter.module_id = target_module_id
      and chapter.trash_id is null
      and exists (
        select 1
        from public.question_bank_with_rating as question
        join public.question_options as option
          on option.question_id = question.id
          and option.user_id = (select auth.uid())
        where question.chapter_id = chapter.id
          and question.user_id = (select auth.uid())
          and question.module_id = target_module_id
          and question.trash_id is null
      and (coalesce(cardinality(selected_ratings), 0) = 0 or question.last_flashcard_rating = any(selected_ratings))
      and (selected_question_ids is null or question.id = any(selected_question_ids))
        group by question.id
        having study_mode = 'flashcards' or pg_catalog.count(option.id) >= 2
      )
    order by pg_catalog.random()
    limit greatest(1, random_chapter_count)
  ), candidates as (
    select
      question.id,
      question.content,
      question.explanation,
      question.chapter_id,
      question.topic_id,
      chapter.title as chapter_title,
      topic.title as topic_title,
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', option.id,
          'content', option.content,
          'isCorrect', option.is_correct
        )
        order by option.position
      ) as option_data
    from public.question_bank_with_rating as question
    join public.question_options as option
      on option.question_id = question.id
      and option.user_id = (select auth.uid())
    left join public.chapters as chapter on chapter.id = question.chapter_id
    left join public.topics as topic on topic.id = question.topic_id
    where question.user_id = (select auth.uid())
      and question.module_id = target_module_id
      and question.trash_id is null
      and (coalesce(cardinality(selected_ratings), 0) = 0 or question.last_flashcard_rating = any(selected_ratings))
      and (selected_question_ids is null or question.id = any(selected_question_ids))
      and (
        scope_mode = 'all'
        or (scope_mode = 'chapter' and question.chapter_id = selected_chapter_id)
        or (scope_mode = 'topic' and question.topic_id = selected_topic_id)
        or (
          scope_mode = 'unassigned'
          and question.chapter_id is null
          and question.topic_id is null
        )
        or (
          scope_mode = 'random_chapters'
          and question.chapter_id in (select id from random_chapters)
        )
      )
    group by question.id, question.content, question.explanation,
      question.chapter_id, question.topic_id, chapter.title, topic.title
    having pg_catalog.bool_or(option.is_correct)
    order by pg_catalog.random()
    limit case
      when requested_question_count is null then null
      else greatest(1, requested_question_count)
    end
  )
  insert into public.study_session_items (
    user_id,
    session_id,
    question_id,
    position,
    question_snapshot,
    options_snapshot,
    explanation_snapshot,
    chapter_id_snapshot,
    topic_id_snapshot,
    chapter_title_snapshot,
    topic_title_snapshot
  )
  select
    (select auth.uid()),
    created_id,
    id,
    pg_catalog.row_number() over ()::integer,
    content,
    option_data,
    explanation,
    chapter_id,
    topic_id,
    chapter_title,
    topic_title
  from candidates;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    delete from public.study_sessions where id = created_id;
    raise exception 'Brak pytań dla wybranego trybu.';
  end if;

  return created_id;
end;
$$;


revoke all on function public.create_filtered_flashcard_session(uuid,text,text,uuid,uuid,integer,integer,boolean,integer[],uuid[]) from public, anon;
grant execute on function public.create_filtered_flashcard_session(uuid,text,text,uuid,uuid,integer,integer,boolean,integer[],uuid[]) to authenticated, service_role;

