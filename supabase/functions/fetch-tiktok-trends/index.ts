import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["US", "TR", "IL", "GB", "DE"];
const PERIODS = ["7", "14", "30"];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const APIFY_TOKEN = Deno.env.get("APIFY_TOKEN");
    if (!APIFY_TOKEN) throw new Error("APIFY_TOKEN not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const today = new Date().toISOString().split("T")[0];
    const results: Record<string, { inserted: number; errors: string[] }> = {};

    for (const country of COUNTRIES) {
      for (const periodDays of PERIODS) {
        const key = `${country}_${periodDays}d`;
        console.log(`Fetching trends for ${country} (${periodDays} days)...`);
        const countryResult = { inserted: 0, errors: [] as string[] };

        try {
          const actorInput = {
            adsCountryCode: country,
            adsScrapeHashtags: true,
            adsTimeRange: periodDays,
            resultsPerPage: 50,
          };

          const apifyUrl = `https://api.apify.com/v2/acts/clockworks~tiktok-trends-scraper/run-sync-get-dataset-items?token=${APIFY_TOKEN}&timeout=300`;

          const response = await fetch(apifyUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(actorInput),
          });

          if (!response.ok) {
            const errText = await response.text();
            countryResult.errors.push(`Apify ${response.status}: ${errText.slice(0, 200)}`);
            results[key] = countryResult;
            continue;
          }

          const rawData = await response.json();
          if (!Array.isArray(rawData) || rawData.length === 0) {
            countryResult.errors.push("No data returned");
            results[key] = countryResult;
            continue;
          }

          console.log(`${key}: got ${rawData.length} items`);

          const rows = rawData.map((item: Record<string, unknown>, idx: number) => ({
            hashtag: (item.hashtag as string) || (item.name as string) || "unknown",
            country_code: country,
            industry_name: (item.industryName as string) || null,
            rank: (item.rank as number) || idx + 1,
            rank_diff: (item.rankDiff as number) || null,
            video_count: (item.videoCount as number) || 0,
            view_count: (item.viewCount as number) || 0,
            is_new: (item.isNew as boolean) || (item.markedAsNew as boolean) || false,
            is_promoted: (item.isPromoted as boolean) || false,
            period: parseInt(periodDays, 10),
            tiktok_url: (item.trendLink as string) || (item.link as string) || null,
            trending_histogram: item.trendingHistogram || item.histogram || null,
            related_creators: item.relatedCreators || item.creators || null,
            fetch_date: today,
          }));
        // Upsert into tiktok_trends in batches of 25
        for (let i = 0; i < rows.length; i += 25) {
          const batch = rows.slice(i, i + 25);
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
          const relatedCreators = (item.relatedCreators || item.creators || []) as any[];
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

          const industryName = (item.industryName as string) || null;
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
            topic: (item.hashtag as string) || (item.name as string) || "unknown",
            category,
            rank: (item.rank as number) || idx + 1,
            rank_diff: (item.rankDiff as number) || null,
            video_count: (item.videoCount as number) || 0,
            view_count: (item.viewCount as number) || 0,
            engagement_count: null,
            is_new: (item.isNew as boolean) || (item.markedAsNew as boolean) || false,
            period: parseInt(periodDays, 10),
            trending_histogram: item.trendingHistogram || item.histogram || null,
            related_videos: relatedVideos.length > 0 ? relatedVideos : null,
            source_url: (item.trendLink as string) || (item.link as string) || null,
            fetch_date: today,
          };
        });

        for (let i = 0; i < platformRows.length; i += 25) {
          const batch = platformRows.slice(i, i + 25);
          const { error } = await supabase
            .from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });

          if (error) {
            countryResult.errors.push(`platform_trends batch ${i}: ${error.message}`);
          }
        }
      } catch (err) {
        countryResult.errors.push(err instanceof Error ? err.message : String(err));
      }

        results[key] = countryResult;
      }
    }

    console.log("Fetch complete:", JSON.stringify(results));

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
