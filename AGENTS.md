# Project rules

- Every edge function must call `requireCronSecret(req, corsHeaders)` from `supabase/functions/_shared/cron-auth.ts` right after the OPTIONS check and return its 401. Why: functions deploy without JWT verification and the repo is public, so the vault-held secret is the only gate.
- Every pg_cron job that calls an edge function builds its headers with `jsonb_build_object` and reads `x-cron-secret` from `vault.decrypted_secrets` (name `CRON_SECRET`); never paste a key or secret literal into a job or migration. Why: job definitions end up in migrations, which are public.
- Every edge function that calls Apify logs the Apify status and error with `console.error` and returns 500 with the error in the body when a call fails or nothing was scraped; it never returns 200 for an empty scrape. Why: silent 200s let data freeze unnoticed.
- A scheduled edge function must finish within the 150s response limit (run slow external calls a few at a time in parallel). Why: past 150s the caller gets a 504 and the real result is lost.
