import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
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

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const APIFY_TOKEN = Deno.env.get("APIFY_TOKEN");
    if (!APIFY_TOKEN) throw new Error("APIFY_TOKEN not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const body = await req.json().catch(() => ({}));
    const countries = body.countries || ["US", "TR"];
    const maxHashtags = body.max_hashtags || 50;
    const fetchDate = body.fetch_date || new Date().toISOString().split("T")[0];

    const allResults: Record<string, any> = {};

    for (const countryCode of countries) {
      console.log(`Processing ${countryCode}...`);

      const { data: trends, error: dbError } = await supabase
        .from("tiktok_trends")
        .select("id, hashtag, rank")
        .eq("country_code", countryCode)
        .eq("fetch_date", fetchDate)
        .is("top_videos", null)
        .order("rank", { ascending: true })
        .limit(maxHashtags);

      if (dbError) throw new Error(`DB error (${countryCode}): ${dbError.message}`);
      if (!trends || trends.length === 0) {
        allResults[countryCode] = { skipped: true, reason: "No empty trends found" };
        continue;
      }

      const allHashtags = [...new Set(trends.map((t) => t.hashtag))];

      // Step 1: For each hashtag, try to reuse top_videos from a previous fetch_date
      const reusedByHashtag: Record<string, any[]> = {};
      let reusedCount = 0;

      for (const ht of allHashtags) {
        const { data: prev, error: prevErr } = await supabase
          .from("tiktok_trends")
          .select("top_videos, fetch_date")
          .eq("hashtag", ht)
          .eq("country_code", countryCode)
          .not("top_videos", "is", null)
          .order("fetch_date", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!prevErr && prev?.top_videos && Array.isArray(prev.top_videos) && prev.top_videos.length > 0) {
          reusedByHashtag[ht.toLowerCase()] = prev.top_videos as any[];
        }
      }

      // Apply reused videos to current trends
      for (const trend of trends) {
        const htLower = trend.hashtag.toLowerCase();
        const vids = reusedByHashtag[htLower];
        if (vids) {
          const { error } = await supabase
            .from("tiktok_trends")
            .update({ top_videos: vids })
            .eq("id", trend.id);
          if (!error) reusedCount++;
        }
      }

      // Step 2: only call Apify for hashtags with no historical top_videos
      const hashtags = allHashtags.filter((h) => !reusedByHashtag[h.toLowerCase()]);
      console.log(
        `${countryCode}: reused ${reusedCount} from history, fetching ${hashtags.length} new hashtags from Apify...`
      );

      if (hashtags.length === 0) {
        allResults[countryCode] = {
          skipped: false,
          reusedFromHistory: reusedCount,
          apifyCalled: false,
          trendsProcessed: trends.length,
        };
        continue;
      }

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
        console.error(`[${countryCode}] Apify error ${response.status}: ${errText.slice(0, 500)}`);
        throw new Error(`Apify error ${response.status} (${countryCode}): ${errText.slice(0, 300)}`);
      }

      const videos = await response.json();
      if (!Array.isArray(videos)) {
        console.error(`[${countryCode}] Unexpected Apify response format`);
        throw new Error(`Unexpected Apify response format for ${countryCode}`);
      }
      if (videos.length === 0) {
        console.error(`[${countryCode}] Apify returned an empty dataset for ${hashtags.length} hashtags`);
        throw new Error(`Apify returned no videos for ${countryCode} (${hashtags.length} hashtags requested)`);
      }

      console.log(`Got ${videos.length} videos from Apify for ${countryCode}`);

      // Group videos by hashtag
      const videosByHashtag: Record<string, any[]> = {};

      for (const video of videos) {
        const videoHashtags: string[] = [];

        if (Array.isArray(video.hashtags)) {
          for (const h of video.hashtags) {
            const name = typeof h === "string" ? h : h?.name || h?.title || "";
            if (name) videoHashtags.push(name.toLowerCase().replace(/^#/, ""));
          }
        }

        const text = video.text || video.desc || "";
        const hashtagMatches = text.match(/#(\w+)/g);
        if (hashtagMatches) {
          for (const m of hashtagMatches) {
            videoHashtags.push(m.slice(1).toLowerCase());
          }
        }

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
                cover:
                  video.covers?.default ||
                  video.covers?.origin ||
                  video.cover ||
                  video.video?.cover ||
                  video.dynamicCover ||
                  video.imagePost?.images?.[0]?.imageURL?.urlList?.[0] ||
                  video.thumbnail ||
                  "",
                author: video.authorMeta?.name || video.author?.uniqueId || video.authorName || "",
                plays: video.playCount || video.plays || 0,
                likes: video.diggCount || video.likes || 0,
              });
            }
          }
        }
      }

      // Update tiktok_trends
      let updated = 0;
      const errors: string[] = [];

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

      allResults[countryCode] = {
        totalVideos: videos.length,
        hashtagsWithVideos: Object.keys(videosByHashtag).length,
        trendsProcessed: trends.length,
        reusedFromHistory: reusedCount,
        apifyHashtagsRequested: hashtags.length,
        updated,
        errors: errors.length > 0 ? errors : undefined,
      };

      console.log(`${countryCode}: Updated ${updated}/${trends.length} trends`);
    }

    return new Response(
      JSON.stringify({ success: true, results: allResults }),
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
