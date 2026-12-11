# Roadmap

- [x] Apify failures return 500 with the error (TikTok, hashtag videos, Instagram)
- [x] "Last updated" line on the homepage
- [x] TikTok badge thresholds 1.15 / 0.85
- [x] Remove the unused ad slot component
- [x] Full run with the new Apify token: 6 TikTok runs, 9 Instagram batches, then the Instagram aggregate
- [x] Instagram thumbnails saved during the scrape; today's cards backfilled
- [x] TikTok Popular Videos filled for today (all lists)
- [x] Trend cards drop a thumbnail that fails to load
- [x] TikTok videos job: 4 daily runs at 10:28, 10:32, 10:36, 10:40 UTC instead of 10:10
- [x] Instagram 7/14/30-day lists pick reels by post time (scrape time only when post time is missing)
- [ ] One-time Instagram backfill (100 reels per keyword, then aggregate 7/14/30) — Dec 11: initial batches 0–2 hit CPU/150s limits, batch 3 succeeded. Missing keywords and batches 4–9 split into two-keyword requests: first 8 succeeded, remaining 23 launch at 16:36/16:38/16:40 UTC and remove their temporary triggers. Check all responses, refresh all periods, report before/after (US 5/5/5; TR 7/7/1). Keep daily schedules at 20.
