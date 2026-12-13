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
- [x] One-time Instagram backfill — Dec 11: all 93 keywords finished at resultsLimit 100, with smaller requests after initial CPU/150s failures. 9,111 upserted reel records, 8,926 unique saved reels, 8,780 saved thumbnails. All 31 smaller requests returned 200; all temporary triggers removed. Sequential aggregate 7/14/30 returned 200: US 13/33/56 and TR 37/60/40 topics (before US 5/5/5, TR 7/7/1). Verified refreshed topics on all six live lists. Daily schedules stay at 20. Apify used $36.65 of its $40 limit; $3.35 remains, below a normal day's Instagram scraping. 146 raw reel thumbnails remain unavailable; not a blocker for the completed backfill.
- [x] Dec 12 TikTok re-run after the Apify limit stop (403 "Monthly usage hard limit exceeded"): 6 fetches, Popular Videos, list refresh incl. 14-day — all 200
- [x] Dec 12 Instagram batches 8 and 9 re-run (260 reels, 13 keywords), then 7/14/30 refresh — all 200
- [x] Daily reason writer: Gemini in two steps (search, then format), sources stored with each text (11:00 UTC, max 40 topics)
- [x] Dec 13 reason writer tightened: specific trigger required, platform-neutral text, fresh texts never overwritten; today's 40 topics re-checked (27 kept, 13 cleared)
- [x] Dec 13 reason follow-ups: 8 vague rows cleared (album, nba, beşiktaş x2, lülülü bizde, سوريا, justgolive, day6), 3 new format-step rules deployed, cards without a text checked on the live site
- [ ] New format-step rules are untested and the daily writer is stopped: Gemini returns 402 "prepayment credits are depleted" (11:00 UTC run wrote nothing). Waits on the user adding credit in Google AI Studio.
- [x] punchthemonkey missing from the homepage: TikTok lists were re-sorted by views before the top-50 cut; they now follow TikTok's own rank
