-- 在正式 Supabase 專案的 SQL Editor 執行；尚未建表會一併建立，已建表則只補上缺少的部分。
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

-- 自訂科目讀書筆記專區：每講的隨堂測驗題目。需先執行 20261226_custom_notes.sql。
begin;

alter table public.custom_notes
  add column if not exists quiz_questions jsonb default '[]'::jsonb;

comment on column public.custom_notes.quiz_questions is
  '隨堂測驗陣列：exam_year、question_text、opt_a~d、answer、exp_a~d_text、exp_a~d_url。';

notify pgrst, 'reload schema';
commit;

-- 自訂科目讀書筆記專區：科目資料夾。需先執行 20261226_custom_notes.sql。
-- 可重複執行；刪除資料夾時，裡面的科目會變成未分類，不會被刪除。
begin;

create table if not exists public.custom_note_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  icon text not null default '📁',
  theme_color text not null default '#f59e0b'
    check (theme_color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.custom_note_subjects
  add column if not exists folder_id uuid
    references public.custom_note_folders (id) on delete set null;

create index if not exists custom_note_subjects_folder_idx
  on public.custom_note_subjects (folder_id);

comment on table public.custom_note_folders is '自訂科目讀書筆記專區的科目資料夾。';

alter table public.custom_note_folders enable row level security;

drop policy if exists custom_note_folders_app_access on public.custom_note_folders;
create policy custom_note_folders_app_access on public.custom_note_folders
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.custom_note_folders to anon, authenticated;

notify pgrst, 'reload schema';
commit;

