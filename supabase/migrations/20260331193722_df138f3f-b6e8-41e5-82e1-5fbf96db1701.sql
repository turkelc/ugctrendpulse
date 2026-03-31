
-- youtube_trends_raw table
CREATE TABLE public.youtube_trends_raw (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  video_id TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  channel_title TEXT,
  category_id TEXT,
  tags JSONB,
  view_count BIGINT,
  like_count INTEGER,
  comment_count INTEGER,
  thumbnail_url TEXT,
  country_code TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  fetch_date DATE NOT NULL DEFAULT CURRENT_DATE,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.youtube_trends_raw ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON public.youtube_trends_raw
  FOR SELECT TO anon, authenticated USING (true);

-- platform_trends table
CREATE TABLE public.platform_trends (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  platform TEXT NOT NULL,
  country_code TEXT NOT NULL,
  category TEXT,
  topic TEXT NOT NULL,
  rank INTEGER,
  rank_diff INTEGER,
  video_count INTEGER,
  view_count BIGINT,
  engagement_count BIGINT,
  is_new BOOLEAN DEFAULT false,
  period INTEGER NOT NULL,
  trending_histogram JSONB,
  related_videos JSONB,
  source_url TEXT,
  fetch_date DATE NOT NULL DEFAULT CURRENT_DATE,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (platform, country_code, topic, category, period, fetch_date)
);

ALTER TABLE public.platform_trends ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON public.platform_trends
  FOR SELECT TO anon, authenticated USING (true);
