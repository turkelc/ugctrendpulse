import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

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

    const body = await req.json().catch(() => ({}));
    const countryCode = body.country_code || "US";
    const maxHashtags = body.max_hashtags || 20;
    const onlyEmpty = body.only_empty ?? false;
    const fetchDate = body.fetch_date || new Date().toISOString().split("T")[0];

    // Get hashtags from DB
    let query = supabase
      .from("tiktok_trends")
      .select("id, hashtag, rank")
      .eq("country_code", countryCode)
      .eq("fetch_date", fetchDate)
      .order("rank", { ascending: true })
      .limit(maxHashtags);

    if (onlyEmpty) {
      query = query.is("top_videos", null);
    }

    const { data: trends, error: dbError } = await query;

    if (dbError) throw new Error(`DB error: ${dbError.message}`);
    if (!trends || trends.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: "No trends found for today. Run fetch-tiktok-trends first." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const hashtags = [...new Set(trends.map((t) => t.hashtag))];
    console.log(`Fetching videos for ${hashtags.length} hashtags in ${countryCode}...`);

    // Call Apify TikTok scraper to get videos for these hashtags
    const apifyUrl = `https://api.apify.com/v2/acts/clockworks~tiktok-scraper/run-sync-get-dataset-items?token=${APIFY_TOKEN}&timeout=300`;

    const apifyInput = {
      hashtags: hashtags,
      resultsPerPage: 3,
      proxyCountryCode: "None",
      shouldDownloadCovers: false,
      shouldDownloadVideos: false,
      shouldDownloadSubtitles: false,
    };

    const response = await fetch(apifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(apifyInput),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Apify error ${response.status}: ${errText.slice(0, 300)}`);
    }

    const videos = await response.json();
    if (!Array.isArray(videos)) {
      throw new Error("Unexpected Apify response format");
    }

    console.log(`Got ${videos.length} videos from Apify`);

    // Group videos by hashtag
    const videosByHashtag: Record<string, any[]> = {};

    for (const video of videos) {
      // Extract hashtags from video
      const videoHashtags: string[] = [];

      if (Array.isArray(video.hashtags)) {
        for (const h of video.hashtags) {
          const name = typeof h === "string" ? h : h?.name || h?.title || "";
          if (name) videoHashtags.push(name.toLowerCase().replace(/^#/, ""));
        }
      }

      // Also check the text/description for hashtags
      const text = video.text || video.desc || "";
      const hashtagMatches = text.match(/#(\w+)/g);
      if (hashtagMatches) {
        for (const m of hashtagMatches) {
          videoHashtags.push(m.slice(1).toLowerCase());
        }
      }

      // Map video to matching hashtags
      for (const ht of hashtags) {
        const htLower = ht.toLowerCase();
        if (videoHashtags.includes(htLower)) {
          if (!videosByHashtag[htLower]) videosByHashtag[htLower] = [];
          if (videosByHashtag[htLower].length < 3) {
            const videoId =
              video.id || video.videoId || (video.webVideoUrl || video.url || "").split("/").pop();
            
            videosByHashtag[htLower].push({
              id: videoId,
              url: video.webVideoUrl || video.url || "",
              desc: (video.text || video.desc || "").slice(0, 100),
              cover: video.covers?.default || video.cover || video.thumbnail || "",
              author: video.authorMeta?.name || video.author?.uniqueId || video.authorName || "",
              plays: video.playCount || video.plays || 0,
              likes: video.diggCount || video.likes || 0,
            });
          }
        }
      }
    }

    console.log(`Grouped videos for ${Object.keys(videosByHashtag).length} hashtags`);

    // Update tiktok_trends with video data
    let updated = 0;
    let errors: string[] = [];

    for (const trend of trends) {
      const htLower = trend.hashtag.toLowerCase();
      const vids = videosByHashtag[htLower];
      if (vids && vids.length > 0) {
        const { error } = await supabase
          .from("tiktok_trends")
          .update({ top_videos: vids })
          .eq("id", trend.id);

        if (error) {
          errors.push(`${trend.hashtag}: ${error.message}`);
        } else {
          updated++;
        }
      }
    }

    console.log(`Updated ${updated} trends with video data`);

    return new Response(
      JSON.stringify({
        success: true,
        totalVideos: videos.length,
        hashtagsWithVideos: Object.keys(videosByHashtag).length,
        updated,
        errors: errors.length > 0 ? errors : undefined,
      }),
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
