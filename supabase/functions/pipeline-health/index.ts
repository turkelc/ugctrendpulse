// Daily pipeline health run: counts today's output of the data jobs and writes
// one row per check to pipeline_health (shown on /status).
// Thresholds live in _shared/health-checks.ts. Run it after all other jobs.
// A second run on the same day replaces that day's rows.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { evaluateHealth, type HealthInput, type ListCount } from "../_shared/health-checks.ts";
import { topicKey, usTopicKeys } from "../_shared/us-topics.ts";

const PLATFORMS = ["tiktok", "instagram", "youtube"];
const COUNTRIES = ["US", "TR"];
const PERIODS = [7, 14, 30];
const HISTORY_DAYS = 7;
const PAGE = 1000;
const APIFY_STATS_TIMEOUT_MS = 90_000;

const LISTS = PLATFORMS.flatMap((platform) =>
  COUNTRIES.flatMap((country_code) => PERIODS.map((period) => ({ platform, country_code, period }))));
type List = typeof LISTS[number];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const dayBefore = (today: string, days: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** Reads every page of a query; `build` must return a stably ordered query. */
async function readAll(label: string, build: () => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/** Rows of one list for today, and row counts for the 7 days before. */
async function readList(supabase: any, list: List, today: string) {
  const label = `${list.platform}/${list.country_code}/${list.period}`;
  const query = (columns: string, options?: Record<string, unknown>) =>
    supabase.from("platform_trends").select(columns, options)
      .eq("platform", list.platform).eq("country_code", list.country_code).eq("period", list.period);

  const rows = await readAll(label, () =>
    query("id, topic, category, country_code").eq("fetch_date", today).order("id", { ascending: true }));
  const previousDays: number[] = [];
  for (let day = 1; day <= HISTORY_DAYS; day++) {
    const { count, error } = await query("id", { count: "exact", head: true }).eq("fetch_date", dayBefore(today, day));
    if (error || count === null) throw new Error(`${label} history: ${error?.message || "no count returned"}`);
    previousDays.push(count);
  }
  return { list, rows, previousDays };
}

/** apify-run-stats has the same cron-secret gate, so the caller's secret is passed on. */
async function readApifyStats(cronSecret: string): Promise<HealthInput["apify"]> {
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/apify-run-stats`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-cron-secret": cronSecret,
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: "{}",
      signal: AbortSignal.timeout(APIFY_STATS_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    const actors = JSON.parse(text)?.actors;
    if (!Array.isArray(actors)) throw new Error("response has no actors");
    return { actors };
  } catch (error) {
    console.error("apify-run-stats could not be read:", (error as Error).message);
    // The table is public: keep the upstream error text in the logs only.
    return { error: "apify-run-stats could not be read; see the function logs" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const startedAt = new Date().toISOString();
    const today = startedAt.slice(0, 10);

    const [lists, reasons, apify] = await Promise.all([
      Promise.all(LISTS.map((list) => readList(supabase, list, today))),
      readAll("topic_insights", () =>
        supabase.from("topic_insights").select("id, topic, date, reason_en")
          .not("reason_en", "is", null).order("id", { ascending: true })),
      readApifyStats(req.headers.get("x-cron-secret") ?? ""),
    ]);

    const written = reasons.filter((r) => String(r.reason_en).trim());
    const explained = new Set(written.map((r) => topicKey(r.topic)));
    const usTopics = [...usTopicKeys(lists.flatMap((l) => l.rows))];
    const tiktokRows = lists.filter((l) => l.list.platform === "tiktok").flatMap((l) => l.rows);

    const rows = evaluateHealth({
      today,
      lists: lists.map(({ list, rows, previousDays }): ListCount => ({ ...list, today: rows.length, previousDays })),
      insightsWritten: written.filter((r) => r.date === today).length,
      usTopics: { total: usTopics.length, withoutReason: usTopics.filter((t) => !explained.has(t)).length },
      tiktokRows: {
        total: tiktokRows.length,
        defaultCategory: tiktokRows.filter((r) => r.category === "Entertainment" || r.category === "General").length,
      },
      apify,
    });

    // Insert first, then drop the rows of an earlier run today, so a failed
    // insert never leaves the day empty.
    const { error: insertError } = await supabase.from("pipeline_health")
      .insert(rows.map((r) => ({ ...r, run_date: today, created_at: startedAt })));
    if (insertError) throw new Error(`insert: ${insertError.message}`);
    const { error: deleteError } = await supabase.from("pipeline_health")
      .delete().eq("run_date", today).lt("created_at", startedAt);
    if (deleteError) throw new Error(`delete earlier run: ${deleteError.message}`);

    const problems = rows.filter((r) => r.status !== "ok");
    for (const p of problems) console.warn(`[${p.status}]`, JSON.stringify(p));
    return json({
      success: true, run_date: today, checks: rows.length,
      fail: rows.filter((r) => r.status === "fail").length,
      warn: rows.filter((r) => r.status === "warn").length,
      problems,
    });
  } catch (error) {
    console.error("pipeline-health failed:", (error as Error).message);
    return json({ success: false, error: (error as Error).message }, 500);
  }
});
