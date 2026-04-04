UPDATE platform_trends pt
SET related_videos = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'video_id', COALESCE(v->>'id', ''),
      'title', COALESCE(v->>'desc', ''),
      'thumbnail_url', COALESCE(v->>'cover', ''),
      'url', COALESCE(v->>'url', ''),
      'channel_title', COALESCE(v->>'author', ''),
      'channel_url', '',
      'avatar', COALESCE(v->>'cover', ''),
      'nickName', COALESCE(v->>'author', ''),
      'profileUrl', ''
    )
  )
  FROM tiktok_trends tt,
       jsonb_array_elements(tt.top_videos) AS v
  WHERE tt.hashtag = pt.topic
    AND tt.country_code = pt.country_code
    AND tt.period = pt.period
    AND tt.fetch_date = pt.fetch_date
    AND tt.top_videos IS NOT NULL
)
WHERE pt.platform = 'tiktok';