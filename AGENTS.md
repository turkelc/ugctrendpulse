# Project rules

- Every edge function must call `requireCronSecret(req, corsHeaders)` from `supabase/functions/_shared/cron-auth.ts` right after the OPTIONS check and return its 401. Why: functions deploy without JWT verification and the repo is public, so the vault-held secret is the only gate.
- Every pg_cron job that calls an edge function builds its headers with `jsonb_build_object` and reads `x-cron-secret` from `vault.decrypted_secrets` (name `CRON_SECRET`); never paste a key or secret literal into a job or migration. Why: job definitions end up in migrations, which are public.
