-- 講次資源連結：為 course_notes 與 custom_notes 各新增 7 個可為空值的連結欄位。
-- 可重複執行，只新增欄位，不會改動既有欄位、資料或 RLS。
begin;

alter table public.course_notes
  add column if not exists report_link text,
  add column if not exists mindmap_link text,
  add column if not exists comic_link text,
  add column if not exists website_link text,
  add column if not exists slides_file_link text,
  add column if not exists merged_document_link text,
  add column if not exists ebook_link text;

alter table public.custom_notes
  add column if not exists report_link text,
  add column if not exists mindmap_link text,
  add column if not exists comic_link text,
  add column if not exists website_link text,
  add column if not exists slides_file_link text,
  add column if not exists merged_document_link text,
  add column if not exists ebook_link text;

commit;

notify pgrst, 'reload schema';
