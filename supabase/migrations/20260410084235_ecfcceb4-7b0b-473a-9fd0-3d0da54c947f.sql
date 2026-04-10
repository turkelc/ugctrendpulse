ALTER TABLE public.instagram_trends ADD COLUMN IF NOT EXISTS related_tags jsonb DEFAULT NULL;
ALTER TABLE public.platform_trends ADD COLUMN IF NOT EXISTS related_tags jsonb DEFAULT NULL;