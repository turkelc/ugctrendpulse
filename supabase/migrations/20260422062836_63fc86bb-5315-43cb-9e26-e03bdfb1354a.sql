CREATE TABLE IF NOT EXISTS public.topic_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  topic TEXT NOT NULL,
  category TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'claude',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (topic)
);

ALTER TABLE public.topic_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read topic_categories"
  ON public.topic_categories FOR SELECT
  TO public
  USING (true);

CREATE INDEX IF NOT EXISTS idx_topic_categories_topic ON public.topic_categories (topic);