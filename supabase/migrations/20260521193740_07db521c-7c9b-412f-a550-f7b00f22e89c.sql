CREATE TABLE IF NOT EXISTS public.instagram_reels_raw (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reel_id text NOT NULL UNIQUE,
  query_keyword text,
  query_category text,
  query_lang text,
  taken_at timestamp with time zone,
  ig_play_count bigint,
  like_count bigint,
  share_count bigint,
  comment_count bigint,
  hashtags jsonb,
  caption_text text,
  username text,
  thumbnail_url text,
  video_url text,
  scraped_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.instagram_reels_raw ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access"
ON public.instagram_reels_raw
FOR SELECT
TO anon, authenticated
USING (true);

CREATE INDEX IF NOT EXISTS idx_instagram_reels_raw_scraped_at ON public.instagram_reels_raw(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_instagram_reels_raw_query_lang ON public.instagram_reels_raw(query_lang);
CREATE INDEX IF NOT EXISTS idx_instagram_reels_raw_query_category ON public.instagram_reels_raw(query_category);