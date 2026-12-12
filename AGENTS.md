# Project rules

- Keep TikTok's restored iframe-first overlay player in `src/components/TikTokPlayer.tsx`, with its existing autoplay URL toggle and no replacement error tiles. Why: the user rejected the changed player appearance and requested the previous behavior.
- Trend cards must not wrap media controls or external links inside a Link; keep the topic Link and non-interactive card navigation separate. Why: nested anchors and link defaults interfere with video controls.

- Keep automatic email-signup scroll rules in `src/lib/emailSignupTrigger.ts` and test their thresholds; use zero-based grid indices and require downward scroll past the target card plus its buffer, so visibility alone never opens the popup.

- Every edge function must call `requireCronSecret(req, corsHeaders)` from `supabase/functions/_shared/cron-auth.ts` right after the OPTIONS check and return its 401. Why: functions deploy without JWT verification and the repo is public, so the vault-held secret is the only gate.
- Every pg_cron job that calls an edge function builds its headers with `jsonb_build_object` and reads `x-cron-secret` from `vault.decrypted_secrets` (name `CRON_SECRET`); never paste a key or secret literal into a job or migration. Why: job definitions end up in migrations, which are public.
- Every edge function that calls Apify logs the Apify status and error with `console.error` and returns 500 with the error in the body when a call fails or nothing was scraped; it never returns 200 for an empty scrape. Why: silent 200s let data freeze unnoticed.
- A scheduled edge function must finish within the 150s response limit (run slow external calls a few at a time in parallel). Why: past 150s the caller gets a 504 and the real result is lost.
- A thumbnail URL is written to the database only after `saveThumbnail` (`supabase/functions/_shared/thumbnails.ts`) confirms the file is in the `thumbnails1` bucket; scrapers save images during the scrape, never in a later job. Why: source image links expire, and paths written ahead of the upload produced 404s on every card.
- `fetch-hashtag-videos` caps each Apify run by item count (results x price per result under the per-run cost limit), one chunk of hashtags per call. Why: the actor rejects a charge cap below $0.50, and one big run breaks the cost limit and the 150s limit.
- The Instagram growth filter lives in `supabase/functions/_shared/instagram-growth.ts` (tested in `src/test/instagramGrowth.test.ts`) and scales the 30-day baseline to the list's window before comparing. Why: comparing a short window with a full month emptied the short lists.
- `aggregate-instagram-trends` returns and logs a per-country `funnel` (hashtags left after each filter step); keep it in step with the filters. Why: it is how list length is diagnosed.
