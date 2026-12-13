CREATE TABLE public.topic_insight_attempts (
  topic_key text PRIMARY KEY,
  attempted_on date NOT NULL DEFAULT CURRENT_DATE,
  outcome text NOT NULL
);
GRANT ALL ON public.topic_insight_attempts TO service_role;
ALTER TABLE public.topic_insight_attempts ENABLE ROW LEVEL SECURITY;