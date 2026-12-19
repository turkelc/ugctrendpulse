// supabase/functions/backfill-topic-categories/index.ts
// Manual job: classifies the topics of one list (platform, country, period) that
// sit in a default category ("Entertainment" / "General") in platform_trends and
// have no saved category yet, and saves the answers in topic_categories.
// New AI classification requires US-list presence; saved categories still load
// for every topic. Call it again while `remaining` is above 0.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { newCategoryState, resolveTopicCategories } from "../_shared/category-classifier.ts";

const BodySchema = z.object({
  platform: z.enum(["tiktok", "instagram", "youtube"]),
  country_code: z.string().regex(/^[A-Z]{2}$/),
  period: z.number().int().min(1).max(365),
  limit: z.number().int().min(1).max(1500).default(1000),
});

const WINDOW_DAYS = 14;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { platform, country_code, period, limit } = parsed.data;

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Walk list history in date windows so every read stays on the
    // (platform, country_code, period, fetch_date) index.
    const day = (d: Date) => d.toISOString().slice(0, 10);
    async function readListTopics(listCountry: string, defaultsOnly: boolean): Promise<Map<string, string>> {
      const found = new Map<string, string>();
      const { data: oldest, error: oldestErr } = await supabase.from("platform_trends").select("fetch_date")
        .eq("platform", platform).eq("country_code", listCountry).eq("period", period)
        .order("fetch_date", { ascending: true }).limit(1).maybeSingle();
      if (oldestErr) throw new Error(`platform_trends oldest date: ${oldestErr.message}`);
      const firstDate = oldest?.fetch_date ?? day(new Date());
      let windowEnd = new Date(Date.now() + 86_400_000);
      while (day(windowEnd) > firstDate) {
        const windowStart = new Date(windowEnd.getTime() - WINDOW_DAYS * 86_400_000);
        for (let from = 0; ; from += 1000) {
          let query = supabase.from("platform_trends").select("topic")
            .eq("platform", platform).eq("country_code", listCountry).eq("period", period)
            .gte("fetch_date", day(windowStart)).lt("fetch_date", day(windowEnd));
          if (defaultsOnly) query = query.in("category", ["Entertainment", "General"]);
          const { data, error } = await query
            .order("fetch_date", { ascending: false }).order("rank", { ascending: true }).order("id", { ascending: true })
            .range(from, from + 999);
          if (error) throw new Error(`platform_trends read ${day(windowStart)}: ${error.message}`);
          for (const r of data || []) {
            const key = (r.topic || "").toLowerCase().trim();
            if (key && !found.has(key)) found.set(key, r.topic);
          }
          if (!data || data.length < 1000) break;
        }
        windowEnd = windowStart;
      }
      return found;
    }

    const topics = await readListTopics(country_code, true);
    // A TR backfill may classify a shared topic, but never one absent from US history.
    const usTopics = country_code === "US"
      ? new Set(topics.keys())
      : new Set((await readListTopics("US", false)).keys());
    const state = newCategoryState();
    const { not_asked } = await resolveTopicCategories(
      supabase, Deno.env.get("GEMINI_API_KEY"), [...topics.values()], state, limit, usTopics,
    );
    const summary = { platform, country_code, period, topics: topics.size, ...state.stats, remaining: not_asked };
    console.log("backfill-topic-categories", JSON.stringify(summary));
    if (state.stats.api_errors > 0) return json({ error: "Gemini API error", ...summary }, 500);
    return json(summary);
  } catch (e) {
    console.error("backfill-topic-categories failed:", (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
