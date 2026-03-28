CREATE TABLE public.tiktok_trends (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  hashtag TEXT NOT NULL,
  country_code TEXT NOT NULL,
  industry_name TEXT,
  rank INTEGER,
  rank_diff INTEGER,
  video_count INTEGER,
  view_count BIGINT,
  is_new BOOLEAN DEFAULT false,
  is_promoted BOOLEAN DEFAULT false,
  period INTEGER NOT NULL,
  tiktok_url TEXT,
  trending_histogram JSONB,
  related_creators JSONB,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fetch_date DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (hashtag, country_code, period, fetch_date)
);

ALTER TABLE public.tiktok_trends ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON public.tiktok_trends FOR SELECT TO anon, authenticated USING (true);