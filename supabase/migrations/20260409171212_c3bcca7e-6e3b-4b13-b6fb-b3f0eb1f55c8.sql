CREATE OR REPLACE FUNCTION public.to_date_immutable(ts timestamptz)
RETURNS date
LANGUAGE sql
IMMUTABLE
AS $$ SELECT ts::date $$;

CREATE UNIQUE INDEX idx_instagram_reels_unique_post_topic_date
ON instagram_reels (post_url, hashtag_topic, public.to_date_immutable(scraped_at))