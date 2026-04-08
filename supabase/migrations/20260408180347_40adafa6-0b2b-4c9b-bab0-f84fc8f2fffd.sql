
CREATE TABLE public.instagram_trends (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  keyword TEXT NOT NULL,
  category TEXT,
  country TEXT NOT NULL DEFAULT 'US',
  reel_count INTEGER NOT NULL DEFAULT 0,
  total_views NUMERIC NOT NULL DEFAULT 0,
  score NUMERIC NOT NULL DEFAULT 0,
  example_post_url TEXT,
  example_image_url TEXT,
  scraped_date DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (keyword, category, country, scraped_date)
);

ALTER TABLE public.instagram_trends ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access"
  ON public.instagram_trends
  FOR SELECT
  TO anon, authenticated
  USING (true);
