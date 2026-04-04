
CREATE TABLE public.youtube_trends_enriched (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  video_id text NOT NULL,
  title text NOT NULL,
  description text,
  channel_title text,
  category_id text,
  tags jsonb,
  view_count bigint,
  like_count integer,
  comment_count integer,
  thumbnail_url text,
  country_code text NOT NULL,
  published_at timestamptz,
  fetch_date date NOT NULL DEFAULT CURRENT_DATE,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  source text DEFAULT 'search',
  UNIQUE(video_id)
);

ALTER TABLE public.youtube_trends_enriched ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON public.youtube_trends_enriched
  FOR SELECT TO anon, authenticated USING (true);
