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
- [ ] One-time Instagram backfill (100 reels per keyword, `resultsLimit: 100`, then aggregate 7/14/30) — waits on more Apify budget: needs about $21.40; the raised $30 monthly limit leaves $16.11 on Dec 11
