import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { apifyRunUrl, logApifyItemCapHit } from "../_shared/apify-cap.ts";
import { cleanTopicName } from "../_shared/topic-name.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["US", "TR"];
const PERIODS = ["7", "30", "90"];
const APIFY_ACTOR = "data_xplorer~tiktok-trends";
// 1.5x the 14-day peak (100 items, $0.125); actor input still requests 100.
const APIFY_SAFETY_CAP = { maxItems: 150, maxTotalChargeUsd: 0.19 };

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const APIFY_TOKEN = Deno.env.get("APIFY_TOKEN");
    if (!APIFY_TOKEN) throw new Error("APIFY_TOKEN not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const today = new Date().toISOString().split("T")[0];
    const results: Record<string, { inserted: number; errors: string[] }> = {};

    let body: any = {};
    try { body = await req.json(); } catch { body = {}; }
    const countries = body.country ? [body.country] : COUNTRIES;
    const periods = body.period ? [String(body.period)] : PERIODS;

    for (const country of countries) {
      for (const periodDays of periods) {
        const key = `${country}_${periodDays}d`;
        console.log(`Fetching trends for ${country} (${periodDays} days)...`);
        const countryResult = { inserted: 0, errors: [] as string[] };

        try {
          const actorInput = {
            trendType: "hashtags",
            maxItems: 100,
            saveMedia: false,
            proxyConfiguration: { useApifyProxy: true },
            hashtagPeriod: periodDays === "7" ? "7" : periodDays === "30" ? "30" : "90",
            countryCode: country,
            industryId: "",
          };

          const apifyUrl = apifyRunUrl(APIFY_ACTOR, "run-sync-get-dataset-items", APIFY_TOKEN, APIFY_SAFETY_CAP, { timeout: "300" });

          const response = await fetch(apifyUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(actorInput),
          });

          if (!response.ok) {
            const errText = await response.text();
            console.error(`[${key}] Apify error ${response.status}: ${errText.slice(0, 500)}`);
            countryResult.errors.push(`Apify ${response.status}: ${errText.slice(0, 300)}`);
            results[key] = countryResult;
            continue;
          }

          let rawData = await response.json();
          if (Array.isArray(rawData)) logApifyItemCapHit(key, rawData.length, APIFY_SAFETY_CAP.maxItems);
          if (!Array.isArray(rawData) || rawData.length === 0) {
            console.error(`[${key}] Apify returned an empty dataset (run failed or produced no items)`);
            countryResult.errors.push("Apify returned no data");
            results[key] = countryResult;
            continue;
          }

          console.log(`${key}: got ${rawData.length} items`);
          // Names are stored without stray punctuation; an item left without a name is dropped.
          // Variants that become the same name are merged below: the list is in rank order and the first one stays.
          const nameOf = (item: Record<string, unknown>) =>
            cleanTopicName((item["Hashtag"] as string) || (item.hashtag as string) || "unknown");
          rawData = rawData.filter((item: Record<string, unknown>) => nameOf(item));

          const rows = rawData.map((item: Record<string, unknown>, idx: number) => ({
            hashtag: nameOf(item),
            country_code: country,
            industry_name: (Array.isArray(item["Industries"]) ? (item["Industries"] as string[])[0] : null) || null,
            rank: (item["Rank"] as number) || idx + 1,
            rank_diff: null,
            video_count: (item["Posts"] as number) || 0,
            view_count: (item["Video Views"] as number) || 0,
            is_new: false,
            is_promoted: false,
            period: parseInt(periodDays, 10),
            tiktok_url: (item["TikTok URL"] as string) || null,
            trending_histogram: item["Trend Data"] || null,
            related_creators: item["Top Creators"] || null,
            fetch_date: today,
          }));
        // Dedupe by conflict key (hashtag,country_code,period,fetch_date)
        const seenRows = new Set<string>();
        const dedupedRows = rows.filter((r: any) => {
          const k = `${r.hashtag}|${r.country_code}|${r.period}|${r.fetch_date}`;
          if (seenRows.has(k)) return false;
          seenRows.add(k);
          return true;
        });
        // Upsert into tiktok_trends in batches of 25
        for (let i = 0; i < dedupedRows.length; i += 25) {
          const batch = dedupedRows.slice(i, i + 25);
          const { error } = await supabase
            .from("tiktok_trends")
            .upsert(batch, { onConflict: "hashtag,country_code,period,fetch_date" });

          if (error) {
            countryResult.errors.push(`DB batch ${i}: ${error.message}`);
          } else {
            countryResult.inserted += batch.length;
          }
        }

        // Also upsert into platform_trends for unified UI
        const platformRows = rawData.map((item: Record<string, unknown>, idx: number) => {
          // Map related_creators to related_videos format for the UI
          const relatedCreators = (item["Top Creators"] || []) as any[];
          const relatedVideos = Array.isArray(relatedCreators)
            ? relatedCreators.map((c: any) => ({
                video_id: "",
                title: "",
                thumbnail_url: c.avatar || c.cover || "",
                url: c.profileUrl || "",
                channel_title: c.nickName || c.nickname || "",
                channel_url: c.profileUrl || "",
                avatar: c.avatar || c.cover || "",
                nickName: c.nickName || c.nickname || "",
                profileUrl: c.profileUrl || "",
              }))
            : [];

          const industryName = (Array.isArray(item["Industries"]) ? (item["Industries"] as string[])[0] : null) || null;
          // Unified category mapping
          const TIKTOK_CATEGORY_MAP: Record<string, string> = {
            "Games": "Gaming",
            "News & Entertainment": "Entertainment",
            "Sports & Outdoor": "Sports",
            "Vehicle & Transportation": "Autos & Vehicles",
            "Beauty & Personal Care": "Beauty & Personal Care",
            "Apparel & Accessories": "Apparel & Accessories",
            "Food & Beverage": "Food & Beverage",
            "Pets": "Pets & Animals",
            "General": "Entertainment",
          };
          const rawCat = industryName || "General";
          const category = TIKTOK_CATEGORY_MAP[rawCat] || rawCat;

          return {
            platform: "tiktok",
            country_code: country,
            topic: nameOf(item),
            category,
            rank: (item["Rank"] as number) || idx + 1,
            rank_diff: null,
            video_count: (item["Posts"] as number) || 0,
            view_count: (item["Video Views"] as number) || 0,
            engagement_count: null,
            is_new: false,
            period: parseInt(periodDays, 10),
            trending_histogram: item["Trend Data"] || null,
            related_videos: relatedVideos.length > 0 ? relatedVideos : null,
            source_url: (item["TikTok URL"] as string) || null,
            fetch_date: today,
          };
        });

        const seenPlat = new Set<string>();
        const dedupedPlatform = platformRows.filter((r: any) => {
          const k = `${r.platform}|${r.country_code}|${r.topic}|${r.category}|${r.period}|${r.fetch_date}`;
          if (seenPlat.has(k)) return false;
          seenPlat.add(k);
          return true;
        });
        for (let i = 0; i < dedupedPlatform.length; i += 25) {
          const batch = dedupedPlatform.slice(i, i + 25);
          const { error } = await supabase
            .from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });

          if (error) {
            countryResult.errors.push(`platform_trends batch ${i}: ${error.message}`);
          }
        }
      } catch (err) {
        console.error(`[${key}] failed:`, err instanceof Error ? err.message : err);
        countryResult.errors.push(err instanceof Error ? err.message : String(err));
      }

        results[key] = countryResult;
      }
    }

    console.log("Fetch complete:", JSON.stringify(results));

    // Never report success when a combination scraped nothing or hit an error.
    const failed = Object.entries(results).filter(
      ([, r]) => r.errors.length > 0 || r.inserted === 0,
    );
    if (failed.length > 0) {
      const message = failed
        .map(([k, r]) => `${k}: ${r.errors.join("; ") || "0 rows written"}`)
        .join(" | ");
      console.error("fetch-tiktok-trends FAILED:", message);
      return new Response(JSON.stringify({ success: false, error: message, results }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Fatal error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
