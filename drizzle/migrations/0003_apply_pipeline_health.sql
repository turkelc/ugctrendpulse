-- One row per health check per run, written by the pipeline-health edge function.
CREATE TABLE public.pipeline_health (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  run_date DATE NOT NULL,
  check_name TEXT NOT NULL,
  platform TEXT,
  country_code TEXT,
  value NUMERIC,
  threshold NUMERIC,
  status TEXT NOT NULL CHECK (status IN ('ok', 'warn', 'fail')),
  details JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.pipeline_health ENABLE ROW LEVEL SECURITY;

-- Public read only: without a write policy, only the service role can write.
CREATE POLICY "Public can read pipeline health"
ON public.pipeline_health
FOR SELECT
USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.pipeline_health FROM anon, authenticated;
GRANT SELECT ON public.pipeline_health TO anon, authenticated;
GRANT ALL ON public.pipeline_health TO service_role;

CREATE INDEX idx_pipeline_health_run_date ON public.pipeline_health (run_date DESC);
