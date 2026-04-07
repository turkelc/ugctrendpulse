
-- instagram_reels table
CREATE TABLE public.instagram_reels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL DEFAULT 'instagram',
  username text,
  view_count numeric,
  hashtags text[],
  clean_caption text,
  post_url text,
  image_url text,
  hashtag_topic text,
  category text,
  scraped_at timestamptz DEFAULT now()
);

ALTER TABLE public.instagram_reels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON public.instagram_reels
  FOR SELECT TO anon, authenticated USING (true);

-- trending_hashtags table
CREATE TABLE public.trending_hashtags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hashtag text NOT NULL,
  category text,
  total_views numeric DEFAULT 0,
  reel_count integer DEFAULT 0,
  scraped_date date DEFAULT CURRENT_DATE
);

ALTER TABLE public.trending_hashtags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access" ON public.trending_hashtags
  FOR SELECT TO anon, authenticated USING (true);
