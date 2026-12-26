-- 在正式 Supabase 專案的 SQL Editor 執行一次。
-- 自訂科目讀書筆記專區：與 custom_courses、course_notes 完全獨立。
-- 可重複執行，不會刪除或改動既有資料。
begin;

create table if not exists public.custom_note_subjects (
  id uuid primary key default gen_random_uuid(),
  subject text not null unique check (btrim(subject) <> ''),
  icon text not null default '📚',
  theme_color text not null default '#3b82f6'
    check (theme_color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_notes (
  id uuid primary key default gen_random_uuid(),
  subject text not null
    references public.custom_note_subjects (subject)
    on update cascade on delete cascade,
  topic text not null check (btrim(topic) <> ''),
  introduction text,
  summary text,
  transcript text,
  personal_notes text,
  associated_urls text,
  class_video_link text,
  notebook_audio_link text,
  document_link text,
  notebook_infographic_link text,
  notebook_quiz_link text,
  notebook_flashcard_link text,
  notebook_overall_link text,
  created_at timestamptz not null default now()
);

create index if not exists custom_notes_subject_created_idx
  on public.custom_notes (subject, created_at);

comment on table public.custom_note_subjects is '自訂科目讀書筆記專區的科目。';
comment on table public.custom_notes is '自訂科目讀書筆記專區的筆記；personal_notes 為 JSON 陣列字串。';

alter table public.custom_note_subjects enable row level security;
alter table public.custom_notes enable row level security;

drop policy if exists custom_note_subjects_app_access on public.custom_note_subjects;
create policy custom_note_subjects_app_access on public.custom_note_subjects
  for all to anon, authenticated using (true) with check (true);

drop policy if exists custom_notes_app_access on public.custom_notes;
create policy custom_notes_app_access on public.custom_notes
  for all to anon, authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete
  on public.custom_note_subjects, public.custom_notes to anon, authenticated;

notify pgrst, 'reload schema';
commit;
