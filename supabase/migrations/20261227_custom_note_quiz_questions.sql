-- 自訂科目讀書筆記專區：每講的隨堂測驗題目。需先執行 20261226_custom_notes.sql。
begin;

alter table public.custom_notes
  add column if not exists quiz_questions jsonb default '[]'::jsonb;

comment on column public.custom_notes.quiz_questions is
  '隨堂測驗陣列：exam_year、question_text、opt_a~d、answer、exp_a~d_text、exp_a~d_url。';

notify pgrst, 'reload schema';
commit;
