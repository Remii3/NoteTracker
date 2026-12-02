-- Short context for overview pages, separate from learning content.
alter table public.modules
  add column description text not null default '',
  add constraint modules_description_length check (char_length(description) <= 1000);

alter table public.chapters
  add column description text not null default '',
  add constraint chapters_description_length check (char_length(description) <= 1000);

-- Existing ownership policies and updated_at triggers also cover these columns.
