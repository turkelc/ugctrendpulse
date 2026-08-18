SELECT cron.unschedule('cic_pt_platform_fetchdate');
SELECT cron.unschedule('cic_yt_raw_country_fetchdate');
DROP INDEX IF EXISTS public.ix_platform_trends_platform_fetch_date;
DROP INDEX IF EXISTS public.ix_youtube_trends_raw_country_fetch_date;