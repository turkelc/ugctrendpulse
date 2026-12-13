// supabase/functions/propagate-trend-insights/index.ts
// SQL-only propagation: copy today's existing topic_insights reasons to any
// sibling platform/country combinations of the same topic that are missing
// an insight row for today. NO Claude, NO web search.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const LISTS = ["tiktok", "instagram", "youtube"].flatMap((platform) =>
  ["US", "TR"].flatMap((country) => [7, 14, 30].map((period) => ({ platform, country, period }))));

Deno.serve(async (req) => {
  try {
    const provided = req.headers.get("x-cron-secret") ?? "";
    const { data: expected, error: vaultErr } = await supabase.rpc("get_cron_secret");
    if (vaultErr || !expected || provided !== expected) {
      console.error("Auth failed", { hasExpected: !!expected, vaultErr: vaultErr?.message });
      return new Response("Unauthorized", { status: 401 });
    }

    // Use the latest fetch_date from platform_trends rather than UTC "today",
    // because daily ingestion may run on a different calendar day than this job.
    // Read the newest fetch_date list by list (platform, country, period): these
    // reads use the list index. One unfiltered read over the whole table hit the
    // statement timeout and failed the job before it copied anything.
    const latestDates = await Promise.all(LISTS.map(async (l) => {
      const { data, error } = await supabase
        .from("platform_trends")
        .select("fetch_date")
        .eq("platform", l.platform)
        .eq("country_code", l.country)
        .eq("period", l.period)
        .order("fetch_date", { ascending: false })
        .limit(1);
      if (error) throw new Error(`latest fetch_date ${l.platform}/${l.country}/${l.period}: ${error.message}`);
      return data?.[0]?.fetch_date as string | undefined;
    }));
    const today = latestDates.filter(Boolean).sort().pop() ?? new Date().toISOString().split("T")[0];
    console.log(`Propagating insights for date=${today}`);

    // 1. Load today's existing insights that actually have a reason.
    const { data: insights, error: insErr } = await supabase
      .from("topic_insights")
      .select("topic, platform, country_code, reason_en, reason_tr, trend_state")
      .eq("date", today)
      .not("reason_en", "is", null);
    if (insErr) throw insErr;

    if (!insights || insights.length === 0) {
      return new Response(
        JSON.stringify({ propagated: 0, message: "No source insights for today" }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    // Group reasons by topic. If multiple insights exist for the same topic,
    // prefer the first non-null reason found.
    const reasonByTopic = new Map<string, { reason_en: string; reason_tr: string | null; trend_state: string | null }>();
    const existingCombos = new Set<string>(); // `${topic}__${platform}__${country_code}`
    for (const i of insights) {
      existingCombos.add(`${i.topic}__${i.platform}__${i.country_code}`);
      if (!reasonByTopic.has(i.topic) && i.reason_en) {
        reasonByTopic.set(i.topic, {
          reason_en: i.reason_en,
          reason_tr: i.reason_tr,
          trend_state: i.trend_state,
        });
      }
    }

    const topics = Array.from(reasonByTopic.keys());
    console.log(`Found ${topics.length} topics with reasons today`);

    // 2. Fetch all platform/country combos for those topics in platform_trends today.
    // Chunk to avoid huge IN() lists.
    const chunkSize = 200;
    const rowsToUpsert: Array<{
      topic: string;
      platform: string;
      country_code: string;
      date: string;
      trend_state: string | null;
      reason_en: string;
      reason_tr: string | null;
    }> = [];

    for (let i = 0; i < topics.length; i += chunkSize) {
      const chunk = topics.slice(i, i + chunkSize);
      const perList = await Promise.all(LISTS.map(async (l) => {
        const { data, error } = await supabase
          .from("platform_trends")
          .select("topic, platform, country_code, is_new")
          .eq("platform", l.platform)
          .eq("country_code", l.country)
          .eq("period", l.period)
          .eq("fetch_date", today)
          .in("topic", chunk);
        if (error) throw new Error(`list ${l.platform}/${l.country}/${l.period}: ${error.message}`);
        return data || [];
      }));
      const combos = perList.flat();

      for (const c of combos || []) {
        const key = `${c.topic}__${c.platform}__${c.country_code}`;
        if (existingCombos.has(key)) continue;
        const r = reasonByTopic.get(c.topic);
        if (!r) continue;
        existingCombos.add(key); // dedupe within this run
        rowsToUpsert.push({
          topic: c.topic,
          platform: c.platform,
          country_code: c.country_code,
          date: today,
          trend_state: r.trend_state ?? (c.is_new ? "new" : "rising"),
          reason_en: r.reason_en,
          reason_tr: r.reason_tr,
        });
      }
    }

    console.log(`Propagating ${rowsToUpsert.length} missing insight rows`);

    // 3. Bulk upsert in batches.
    let propagated = 0;
    const batchSize = 500;
    for (let i = 0; i < rowsToUpsert.length; i += batchSize) {
      const batch = rowsToUpsert.slice(i, i + batchSize);
      const { error } = await supabase
        .from("topic_insights")
        .upsert(batch, { onConflict: "topic,platform,country_code,date" });
      if (error) {
        console.error(`Batch upsert failed (i=${i}):`, error.message);
        throw new Error(`upsert failed: ${error.message}`);
      } else {
        propagated += batch.length;
      }
    }

    return new Response(
      JSON.stringify({
        propagated,
        source_insights: insights.length,
        unique_topics: topics.length,
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});