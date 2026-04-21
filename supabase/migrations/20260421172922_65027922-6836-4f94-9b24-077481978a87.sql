CREATE TABLE public.topic_insights (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  topic TEXT NOT NULL,
  platform TEXT NOT NULL,
  country_code TEXT NOT NULL,
  date DATE NOT NULL,
  trend_state TEXT,
  reason_en TEXT,
  reason_tr TEXT,
  generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT topic_insights_unique UNIQUE (topic, platform, country_code, date)
);

ALTER TABLE public.topic_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read topic insights"
ON public.topic_insights
FOR SELECT
USING (true);

CREATE INDEX idx_topic_insights_lookup
ON public.topic_insights (topic, platform, country_code, date);
