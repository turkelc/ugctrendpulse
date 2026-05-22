
-- Remove old Bright Data based Instagram pipeline cron jobs and previous fetch job
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname IN (
  'fetch-instagram-trends-daily',
  'analyze-instagram-trends-daily',
  'instagram-to-platform-trends-daily'
);

-- New unified daily Instagram job at 03:00 UTC
SELECT cron.schedule(
  'instagram-pipeline-daily',
  '0 3 * * *',
  $$
  DO $body$
  DECLARE
    i int;
  BEGIN
    FOR i IN 0..8 LOOP
      PERFORM net.http_post(
        url := 'https://hdbqymanropabnwivkqy.supabase.co/functions/v1/fetch-instagram-trends',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhkYnF5bWFucm9wYWJud2l2a3F5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc3NzQ1MjksImV4cCI6MjA4MzM1MDUyOX0.GAvR9zJ8vFULv-h7_b50ovPj3SyFqjwZLeClLU8WJlU"}'::jsonb,
        body := jsonb_build_object('testMode', false, 'batchIndex', i, 'batchSize', 10)
      );
      IF i < 8 THEN
        PERFORM pg_sleep(35);
      END IF;
    END LOOP;
    PERFORM pg_sleep(60);
    PERFORM net.http_post(
      url := 'https://hdbqymanropabnwivkqy.supabase.co/functions/v1/aggregate-instagram-trends',
      headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhkYnF5bWFucm9wYWJud2l2a3F5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc3NzQ1MjksImV4cCI6MjA4MzM1MDUyOX0.GAvR9zJ8vFULv-h7_b50ovPj3SyFqjwZLeClLU8WJlU"}'::jsonb,
      body := '{}'::jsonb
    );
  END
  $body$;
  $$
);
