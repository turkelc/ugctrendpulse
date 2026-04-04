ALTER TABLE youtube_trends_raw ADD COLUMN IF NOT EXISTS channel_id text;
ALTER TABLE youtube_trends_enriched ADD COLUMN IF NOT EXISTS channel_id text;