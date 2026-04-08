import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Accept optional scraped_date param for backfilling
    let targetDate: string | null = null;
    try {
      const body = await req.json();
      targetDate = body.scraped_date || null;
    } catch {
      // no body is fine
    }

    if (!targetDate) {
      targetDate = new Date().toISOString().slice(0, 10);
    }

    console.log(`Processing instagram_trends for date: ${targetDate}`);

    // Fetch all instagram_trends for the target date (paginated)
    let allTrends: any[] = [];
    let from = 0;
    const PAGE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("instagram_trends")
        .select("keyword, category, country, score, total_views, reel_count, example_post_url, example_image_url, scraped_date")
        .eq("scraped_date", targetDate)
        .range(from, from + PAGE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      allTrends = allTrends.concat(data);
      if (data.length < PAGE) break;
      from += PAGE;
    }

    console.log(`Fetched ${allTrends.length} instagram_trends rows for ${targetDate}`);

    // Filter out blacklisted keywords before processing
    const beforeFilter = allTrends.length;
    allTrends = allTrends.filter((row: any) => {
      const kw = (row.keyword || "").toLowerCase().trim();
      return !IG_KEYWORD_BLACKLIST.has(kw);
    });
    console.log(`Filtered ${beforeFilter - allTrends.length} blacklisted keywords, ${allTrends.length} remaining`);

    if (allTrends.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No data for this date", date: targetDate }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Group by category + country, sort by score desc, assign rank
    const groups = new Map<string, any[]>();
    for (const row of allTrends) {
      const key = `${row.category || ""}||${row.country || "US"}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }

    const platformRows: any[] = [];
    for (const [, items] of groups) {
      // Sort by score descending
      items.sort((a: any, b: any) => (b.score || 0) - (a.score || 0));
      items.forEach((row: any, idx: number) => {
        const relatedVideos = row.example_post_url
          ? [{ url: row.example_post_url, thumbnail_url: row.example_image_url || "" }]
          : null;

        platformRows.push({
          platform: "instagram",
          country_code: row.country || "US",
          category: row.category || null,
          topic: row.keyword,
          rank: idx + 1,
          view_count: Math.round(row.total_views || 0),
          video_count: row.reel_count || 0,
          engagement_count: null,
          is_new: false,
          period: 7,
          trending_histogram: null,
          related_videos: relatedVideos,
          source_url: row.example_post_url || null,
          fetch_date: targetDate,
          rank_diff: null,
        });
      });
    }

    // Delete existing instagram rows for this date before upserting
    const { error: delError } = await supabase
      .from("platform_trends")
      .delete()
      .eq("platform", "instagram")
      .eq("fetch_date", targetDate);
    if (delError) throw delError;

    // Upsert in batches
    const BATCH = 500;
    let upserted = 0;
    for (let i = 0; i < platformRows.length; i += BATCH) {
      const batch = platformRows.slice(i, i + BATCH);
      const { error } = await supabase
        .from("platform_trends")
        .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
      if (error) throw error;
      upserted += batch.length;
    }

    console.log(`Upserted ${upserted} platform_trends rows for instagram ${targetDate}`);

    return new Response(
      JSON.stringify({ success: true, date: targetDate, upserted }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
