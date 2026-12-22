-- 方塊消消樂與方塊消消樂 改：記錄每局模式（classic／adaptive／bricks）。
-- 舊成績維持 NULL，後台顯示「未記錄模式」。可重複執行，不更動既有資料。
alter table public.game_records add column if not exists play_mode text;

comment on column public.game_records.play_mode is
  '方塊消消樂遊戲模式：classic 經典配對、adaptive 單字魔法書、bricks 消去三磚；NULL 為未記錄。';

notify pgrst, 'reload schema';
