ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS grade_access_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tarot_grade_rules jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.system_settings.grade_access_settings IS
  'Per-grade (7, 8, 9) theme and background music access; missing grades use legacy global settings.';
COMMENT ON COLUMN public.system_settings.tarot_grade_rules IS
  'Per-grade (7, 8, 9) tarot unlock count and minimum score; missing grades use legacy global rules.';
