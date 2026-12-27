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
