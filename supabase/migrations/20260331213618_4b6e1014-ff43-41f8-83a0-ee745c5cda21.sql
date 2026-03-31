
-- Backfill platform_trends.related_videos from tiktok_trends.related_creators
UPDATE platform_trends pt
SET related_videos = (
  SELECT COALESCE(tt.related_creators, '[]'::jsonb)
  FROM tiktok_trends tt
  WHERE tt.hashtag = pt.topic
    AND tt.country_code = pt.country_code
    AND tt.period = pt.period
    AND tt.fetch_date = pt.fetch_date
  LIMIT 1
)
WHERE pt.platform = 'tiktok'
  AND pt.related_videos IS NULL;

-- Also insert period=30 TikTok data into platform_trends from tiktok_trends
INSERT INTO platform_trends (platform, country_code, topic, category, rank, rank_diff, video_count, view_count, engagement_count, is_new, period, trending_histogram, related_videos, source_url, fetch_date, fetched_at)
SELECT
  'tiktok',
  tt.country_code,
  tt.hashtag,
  COALESCE(tt.industry_name, 'General'),
  tt.rank,
  tt.rank_diff,
  tt.video_count,
  tt.view_count,
  NULL,
  tt.is_new,
  tt.period,
  tt.trending_histogram,
  tt.related_creators,
  tt.tiktok_url,
  tt.fetch_date,
  tt.fetched_at
FROM tiktok_trends tt
WHERE tt.period = 30
ON CONFLICT (platform, country_code, topic, category, period, fetch_date) DO NOTHING;
