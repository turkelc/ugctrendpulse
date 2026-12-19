# TrendZone

**Live site:** https://trendzone.me

TrendZone helps UGC creators find hashtags and topics that are rising on TikTok, Instagram and YouTube
before they peak. It collects trend data every day for the US and Turkey, groups it by topic, and uses an
LLM to explain why each topic is trending and how a creator could use it.

Built by Cem Turkel. The front end was built with [Lovable](https://lovable.dev) (most commits come from
its bot). I designed the data pipeline, the scheduling and the AI analysis, and wrote the prompts.

## How it works

```
 Apify (TikTok, Instagram)  ─┐
 YouTube Data API           ─┼─▶  fetch-* functions  ─▶  raw tables
                             │                              │
 pg_cron (daily schedules) ──┘                              ▼
                                         aggregate-* / *-to-platform-trends
                                                            │
                                                            ▼
                                     platform_trends, topic_insights  ◀──  Gemini (Google AI API)
                                                            │
                                                            ▼
                                               React front end (trendzone.me)
```

1. **Collect.** Scheduled jobs (`pg_cron`) call Supabase Edge Functions that pull trending hashtags and
   videos from TikTok and Instagram (via Apify) and from the YouTube Data API, for 7, 30 and 90-day windows.
2. **Clean and combine.** Aggregation functions merge the raw rows, remove duplicates and map each
   platform's trends to a shared topic list (`platform_trends`). Topics that arrive with only a default
   category are sorted into one of the shared categories by Gemini, many topics per request
   (`topic_categories`). Each topic also gets its related hashtags: the tags that appear in at least
   two of its own stored videos (`platform_trends.related_tags`). Video covers and creator pictures are
   copied to storage, because the platforms' own image links expire.
3. **Explain.** `generate-trend-insights` first asks Gemini to explain each topic from the captions, titles and
   descriptions of its stored videos; topics the videos cannot explain get a second request with web search
   (at most 30 per run). It stores a short explanation of why the topic is trending (`topic_insights`). `propagate-trend-insights` copies those insights
   to the related platform rows.
4. **Show.** The React app reads the tables through the Supabase client: trend lists by platform and
   country, topic detail pages, TV-series and music trend pages, and a blog.

## Tech stack

- **Front end:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Back end:** Supabase (Postgres, Edge Functions on Deno, `pg_cron`, Vault for secrets)
- **Data sources:** Apify actors for TikTok and Instagram, YouTube Data API
- **AI:** Google Gemini for topic categories and topic insights

## Repository layout

| Path | What is in it |
|---|---|
| `src/pages` | Site pages (home, trend detail, series and music trends, blog, about) |
| `src/components` | UI components |
| `supabase/functions` | Edge Functions: fetching, aggregation and AI insight jobs |
| `supabase/migrations` | Database schema, row-level security policies and schedules |

## Run it locally

```sh
npm install
npm run dev
```

The `.env` file holds only the Supabase project URL and the public (anon) key, which every browser that
opens the site already receives. API keys for Apify, YouTube and Gemini are stored as Supabase secrets
and are not in this repository.
