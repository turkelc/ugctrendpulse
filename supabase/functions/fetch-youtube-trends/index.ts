import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["US", "TR"];
const CATEGORY_IDS = ["1", "2", "10", "15", "17", "19", "20", "22", "23", "24", "25", "26", "27", "28"];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const YOUTUBE_API_KEY = Deno.env.get("YOUTUBE_API_KEY");
    if (!YOUTUBE_API_KEY) throw new Error("YOUTUBE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const today = new Date().toISOString().split("T")[0];
    let quotaUsed = 0;
    let quotaExhausted = false;

    const perCountry: Record<string, { videos: number; categories: Record<string, number>; errors: number }> = {};
    for (const c of COUNTRIES) perCountry[c] = { videos: 0, categories: {}, errors: 0 };

    for (const country of COUNTRIES) {
      if (quotaExhausted) break;
      for (const categoryId of CATEGORY_IDS) {
        if (quotaExhausted) break;

        const url =
          `https://www.googleapis.com/youtube/v3/videos` +
          `?part=snippet,statistics&chart=mostPopular` +
          `&regionCode=${country}&videoCategoryId=${categoryId}` +
          `&maxResults=50&key=${YOUTUBE_API_KEY}`;

        try {
          const resp = await fetch(url);
          quotaUsed += 1;

          if (!resp.ok) {
            const errText = await resp.text();
            if (resp.status === 403 && errText.includes("quota")) {
              console.error(`Quota exhausted at ${country}/${categoryId}`);
              quotaExhausted = true;
              break;
            }
            perCountry[country].errors++;
            console.warn(`mostPopular error ${country}/${categoryId}: ${resp.status} ${errText.slice(0, 160)}`);
            continue;
          }

          const data = await resp.json();
          const items = data.items || [];
          if (items.length === 0) {
            perCountry[country].categories[categoryId] = 0;
            continue;
          }

          const rows = items.map((item: any) => ({
            video_id: item.id,
            title: item.snippet?.title || "",
            description: item.snippet?.description || "",
            channel_title: item.snippet?.channelTitle || "",
            channel_id: item.snippet?.channelId || null,
            category_id: item.snippet?.categoryId || categoryId,
            tags: item.snippet?.tags || [],
            view_count: parseInt(item.statistics?.viewCount || "0", 10),
            like_count: parseInt(item.statistics?.likeCount || "0", 10),
            comment_count: parseInt(item.statistics?.commentCount || "0", 10),
            thumbnail_url:
              item.snippet?.thumbnails?.high?.url ||
              item.snippet?.thumbnails?.default?.url ||
              "",
            country_code: country,
            published_at: item.snippet?.publishedAt || null,
            fetch_date: today,
            source: "mostPopular",
          }));

          for (let i = 0; i < rows.length; i += 25) {
            const batch = rows.slice(i, i + 25);
            const { error } = await supabase
              .from("youtube_trends_raw")
              .upsert(batch, { onConflict: "video_id,fetch_date" });
            if (error) console.error(`Upsert error ${country}/${categoryId}:`, error.message);
          }

          perCountry[country].videos += rows.length;
          perCountry[country].categories[categoryId] = rows.length;
          console.log(`${country}/${categoryId}: ${rows.length} videos`);
        } catch (e: any) {
          perCountry[country].errors++;
          console.error(`Fetch error ${country}/${categoryId}:`, e?.message);
        }
      }
    }

    const finalSummary = {
      success: true,
      fetch_date: today,
      quota_used: quotaUsed,
      quota_exhausted: quotaExhausted,
      per_country: perCountry,
      total_videos: Object.values(perCountry).reduce((s, c) => s + c.videos, 0),
    };

    console.log("=== DONE ===", JSON.stringify(finalSummary));

    return new Response(JSON.stringify(finalSummary), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("fetch-youtube-trends error:", err);
    return new Response(JSON.stringify({ error: (err as any)?.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});