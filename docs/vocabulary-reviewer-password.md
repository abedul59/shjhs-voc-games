# 單字範圍審題器獨立密碼

1. 在已有段考草稿及草稿刪除函式的 Supabase 專案執行 `supabase/migrations/20261214_vocabulary_reviewer_password.sql`。
2. 為正式站設定伺服器環境變數 `SUPABASE_SERVICE_KEY` 或 `SUPABASE_SECRET_KEY`，以及專供此設定使用的 `REVIEWER_PASSWORD_ADMIN_KEY`。已有 `ADMIN_PASSWORD` 時可作為設定金鑰。金鑰只放在伺服器。
3. 執行 `supabase/migrations/20261215_reviewer_password_length.sql`。用總管理員帳號到「自動化工程」設定新密碼（至少 8 字元）。首次儲存需要驗證管理金鑰，同一工作階段後續只需輸入新密碼。
4. 審題器及其資料庫草稿使用自訂密碼。其他出題器持續使用其原有驗證。變更密碼後，重新開啟審題器即可使用新密碼。

資料庫保留密碼的 bcrypt 雜湊。首次完成設定前，線上審題器不接受動態密碼。
