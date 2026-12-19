// Read-only owner diagnostic: actual item and cost peaks for the last 14 days.
// Starts no Actor runs and returns no credentials.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireCronSecret } from "../_shared/cron-auth.ts";

const ACTORS = [
  "data_xplorer~tiktok-trends",
  "clockworks~tiktok-scraper",
  "clockworks~tiktok-trends-scraper",
  "apify~instagram-hashtag-scraper",
] as const;
const WINDOW_DAYS = 14;
const PAGE_SIZE = 1000;
const CONCURRENCY = 16;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function apify(path: string, token: string): Promise<any> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`https://api.apify.com/v2/${path}${sep}token=${encodeURIComponent(token)}`, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(`Apify stats error ${res.status} on ${path.split("?")[0]}: ${text.slice(0, 500)}`);
    throw new Error(`Apify ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function listRuns(actor: string, token: string, since: string): Promise<any[]> {
  const runs: any[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const path = `acts/${actor}/runs?desc=1&limit=${PAGE_SIZE}&offset=${offset}&startedAfter=${encodeURIComponent(since)}`;
    const page = (await apify(path, token)).data?.items ?? [];
    runs.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return runs;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const token = Deno.env.get("APIFY_TOKEN") ?? Deno.env.get("APIFY_API_KEY");
    if (!token) throw new Error("APIFY_TOKEN not configured");
    const sinceDate = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
    const since = sinceDate.toISOString();

    const results = await Promise.all(ACTORS.map(async (actor) => {
      const allRuns = await listRuns(actor, token, since);
      const runs = allRuns.filter((r) => r.status === "SUCCEEDED" && r.defaultDatasetId);
      let cursor = 0;
      const measured: any[] = [];
      const worker = async () => {
        while (cursor < runs.length) {
          const run = runs[cursor++];
          try {
            const dataset = (await apify(`datasets/${run.defaultDatasetId}`, token)).data;
            measured.push({
              id: run.id,
              startedAt: run.startedAt,
              items: Number(dataset?.itemCount ?? 0),
              costUsd: Number(run.usageTotalUsd ?? run.usageUsd ?? 0),
            });
          } catch (error) {
            console.error(`Dataset stats failed for ${actor} run ${run.id}: ${(error as Error).message}`);
            throw error;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, runs.length) }, worker));

      const byItems = measured.reduce((best, r) => !best || r.items > best.items ? r : best, null as any);
      const byCost = measured.reduce((best, r) => !best || r.costUsd > best.costUsd ? r : best, null as any);
      const summary = {
        actor,
        window_start: since,
        runs_in_window: allRuns.length,
        successful_runs_measured: measured.length,
        max_items: byItems?.items ?? 0,
        max_items_run: byItems ? { id: byItems.id, startedAt: byItems.startedAt, costUsd: byItems.costUsd } : null,
        max_cost_usd: byCost?.costUsd ?? 0,
        max_cost_run: byCost ? { id: byCost.id, startedAt: byCost.startedAt, items: byCost.items } : null,
        suggested_max_items: Math.ceil((byItems?.items ?? 0) * 1.5),
        suggested_max_total_charge_usd: Math.ceil((byCost?.costUsd ?? 0) * 1.5 * 100) / 100,
      };
      console.log("Apify run peaks", JSON.stringify(summary));
      return summary;
    }));

    return json({ success: true, window_days: WINDOW_DAYS, actors: results });
  } catch (error) {
    console.error("apify-run-stats failed:", (error as Error).message);
    return json({ success: false, error: (error as Error).message }, 500);
  }
});
