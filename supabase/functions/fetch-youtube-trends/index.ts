import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["TR", "US"];
const CATEGORY_IDS = ["1", "2", "10", "15", "17", "19", "20", "22", "23", "24", "25", "26", "27", "28"];

const CATEGORY_MAP: Record<string, string> = {
  "1": "Film & Animation", "2": "Autos & Vehicles", "10": "Music",
  "15": "Pets & Animals", "17": "Sports", "19": "Travel & Events",
  "20": "Gaming", "22": "People & Blogs", "23": "Comedy",
  "24": "Entertainment", "25": "News & Politics", "26": "How-to & Style",
  "27": "Education", "28": "Science & Technology",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const YOUTUBE_API_KEY = Deno.env.get("YOUTUBE_API_KEY");
    if (!YOUTUBE_API_KEY) throw new Error("YOUTUBE_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const today = new Date().toISOString().split("T")[0];
    const summary: any[] = [];

    for (const country of COUNTRIES) {
      for (const catId of CATEGORY_IDS) {
        const catName = CATEGORY_MAP[catId] || catId;
        const seenIds = new Set<string>();
        let allItems: any[] = [];
        let nextPageToken: string | undefined = undefined;
        let totalPages = 0;
        let duplicates = 0;

        for (let page = 0; page < 200; page++) {
          let url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=${country}&videoCategoryId=${catId}&maxResults=50&key=${YOUTUBE_API_KEY}`;
          if (nextPageToken) url += `&pageToken=${nextPageToken}`;

          try {
            const resp = await fetch(url);
            if (!resp.ok) {
              const errText = await resp.text();
              console.error(`API error ${country}/${catName} p${page}: ${resp.status} ${errText}`);
              break;
            }
            const data = await resp.json();
            totalPages++;
            const pageItems = data.items || [];

            for (const item of pageItems) {
              if (seenIds.has(item.id)) {
                duplicates++;
              } else {
                seenIds.add(item.id);
                allItems.push(item);
              }
            }

            nextPageToken = data.nextPageToken;
            if (!nextPageToken) break;
          } catch (e) {
            console.error(`Fetch error ${country}/${catName} p${page}:`, e.message);
            break;
          }
        }

        console.log(`${country}/${catName}: ${totalPages} pages, ${allItems.length} unique, ${duplicates} dupes`);

        // Upsert into youtube_trends_raw
        if (allItems.length > 0) {
          const rawRows = allItems.map((item: any) => ({
            video_id: item.id,
            title: item.snippet?.title || "",
            description: item.snippet?.description || "",
            channel_title: item.snippet?.channelTitle || "",
            category_id: item.snippet?.categoryId || "",
            tags: item.snippet?.tags || [],
            view_count: parseInt(item.statistics?.viewCount || "0", 10),
            like_count: parseInt(item.statistics?.likeCount || "0", 10),
            comment_count: parseInt(item.statistics?.commentCount || "0", 10),
            thumbnail_url: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || "",
            country_code: country,
            published_at: item.snippet?.publishedAt || null,
            fetch_date: today,
          }));

          for (let i = 0; i < rawRows.length; i += 25) {
            const batch = rawRows.slice(i, i + 25);
            const { error } = await supabase
              .from("youtube_trends_raw")
              .upsert(batch, { onConflict: "video_id" });
            if (error) console.error(`Upsert error ${country}/${catName}:`, error.message);
          }
        }

        summary.push({
          country_code: country,
          category_id: catId,
          category_name: catName,
          total_pages_fetched: totalPages,
          unique_video_count: allItems.length,
          duplicate_count: duplicates,
        });
      }
    }

    return new Response(JSON.stringify({ success: true, summary }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("fetch-youtube-trends error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
