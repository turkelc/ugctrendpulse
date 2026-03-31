
-- Merge top_videos into related_videos for TikTok entries that have top_videos in tiktok_trends
UPDATE platform_trends pt
SET related_videos = (
  SELECT
    COALESCE(tt.top_videos, '[]'::jsonb) || COALESCE(pt.related_videos, '[]'::jsonb)
  FROM tiktok_trends tt
  WHERE tt.hashtag = pt.topic
    AND tt.country_code = pt.country_code
    AND tt.period = pt.period
    AND tt.fetch_date = pt.fetch_date
    AND tt.top_videos IS NOT NULL
  LIMIT 1
)
WHERE pt.platform = 'tiktok'
  AND EXISTS (
    SELECT 1 FROM tiktok_trends tt
    WHERE tt.hashtag = pt.topic
      AND tt.country_code = pt.country_code
      AND tt.period = pt.period
      AND tt.fetch_date = pt.fetch_date
      AND tt.top_videos IS NOT NULL
  );
