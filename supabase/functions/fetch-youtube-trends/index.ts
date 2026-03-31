import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["TR", "US"];

const TAG_BLACKLIST = new Set([
  // English generic
  "funny", "viral", "shorts", "youtube", "video", "trending", "foryou", "fyp",
  "new", "best", "top", "official", "music", "song", "live", "stream", "gaming",
  "gameplay", "vlog", "daily", "life", "food", "love", "like", "follow",
  "subscribe", "comments", "reaction", "review", "trailer", "highlights",
  "compilation", "edit", "reels", "tiktok", "instagram", "social", "media",
  "content", "creator", "2024", "2025", "2026", "game", "mobile",
  // Turkish generic
  "oyun", "türkçe", "eğlenceli", "izliyor", "oynuyor", "yayın", "eğlence",
  "komik", "izle", "videoları", "türkiye", "ama", "animasyon", "mod",
  "parodileri", "kerem", "komiser", "efekan", "türk", "yeni", "en", "iyi",
  "nasıl", "nedir", "ile", "için", "vs", "karşı",
  // Category names (lowercase)
  "entertainment", "people & blogs", "sports", "comedy", "education",
  "news & politics", "how-to & style", "film & animation",
  "science & technology", "travel & events", "autos & vehicles",
  "pets & animals",
]);

const CATEGORY_MAP: Record<string, string> = {
  "1": "Film & Animation",
  "2": "Autos & Vehicles",
  "10": "Music",
  "15": "Pets & Animals",
  "17": "Sports",
  "19": "Travel & Events",
  "20": "Gaming",
  "22": "People & Blogs",
  "23": "Comedy",
  "24": "Entertainment",
  "25": "News & Politics",
  "26": "How-to & Style",
  "27": "Education",
  "28": "Science & Technology",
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
    const results: Record<string, any> = {};

    for (const country of COUNTRIES) {
      console.log(`Fetching YouTube trends for ${country}...`);

      // Fetch up to 200 videos using pagination
      let allItems: any[] = [];
      let pageToken = "";
      for (let page = 0; page < 4; page++) {
        const tokenParam = pageToken ? `&pageToken=${pageToken}` : "";
        const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=${country}&maxResults=50&key=${YOUTUBE_API_KEY}${tokenParam}`;
        const resp = await fetch(url);
        if (!resp.ok) {
          const errText = await resp.text();
          console.error(`YouTube API error for ${country} page ${page}: ${resp.status} ${errText}`);
          break;
        }
        const data = await resp.json();
        allItems = allItems.concat(data.items || []);
        pageToken = data.nextPageToken || "";
        if (!pageToken) break;
      }
      console.log(`Got ${allItems.length} videos for ${country}`);
      const items = allItems;
      if (items.length === 0) {
        results[country] = { error: "No videos fetched" };
        continue;
      }

      // Upsert raw videos
      const rawRows = items.map((item: any) => ({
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

      // Upsert in batches
      for (let i = 0; i < rawRows.length; i += 25) {
        const batch = rawRows.slice(i, i + 25);
        const { error: rawErr } = await supabase
          .from("youtube_trends_raw")
          .upsert(batch, { onConflict: "video_id" });
        if (rawErr) console.error(`Raw upsert error for ${country}:`, rawErr.message);
      }

      // Aggregate into platform_trends by category
      const categoryGroups: Record<string, any[]> = {};
      for (const item of items) {
        const catId = item.snippet?.categoryId || "0";
        const catName = CATEGORY_MAP[catId] || "Other";
        if (!categoryGroups[catName]) categoryGroups[catName] = [];
        categoryGroups[catName].push(item);
      }

      // Extract top tags per category as topics (two-pass with whole-word normalization)
      const platformRows: any[] = [];

      // Helper: strip punctuation from a tag for cleaner matching
      function stripPunctuation(s: string): string {
        return s.replace(/[.\-_…!?,:;'"()[\]{}#@*+=/\\|<>~`^%$&]+/g, ' ').replace(/\s+/g, ' ').trim();
      }

      // Helper: check if `tag` contains `base` as a whole word (after stripping punctuation)
      function containsWholeWord(tag: string, base: string): boolean {
        const cleanTag = stripPunctuation(tag);
        const cleanBase = stripPunctuation(base);
        const escaped = cleanBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`, 'iu');
        return regex.test(cleanTag);
      }

      // Helper: check if a tag contains any blacklisted word as whole word
      function containsBlacklistedWord(tag: string): boolean {
        const words = stripPunctuation(tag).split(/\s+/);
        return words.some(w => TAG_BLACKLIST.has(w));
      }

      for (const [category, vids] of Object.entries(categoryGroups)) {
        // Pass 1: collect all candidate topics (first meaningful tag per video)
        const rawTagMap: Record<string, any[]> = {};
        const categoryLower = category.toLowerCase();
        for (const vid of vids) {
          const tags: string[] = vid.snippet?.tags || [];
          let topic = ""; // empty means no valid topic found
          if (tags.length > 0) {
            const meaningfulTag = tags.find((t: string) => {
              const lower = t.toLowerCase().trim();
              return lower.length > 2 && lower.length < 50 && !containsBlacklistedWord(lower) && lower !== categoryLower;
            });
            if (meaningfulTag) topic = meaningfulTag.toLowerCase();
          }
          // Skip videos with no meaningful topic (don't use category as fallback)
          if (!topic) continue;
          if (!rawTagMap[topic]) rawTagMap[topic] = [];
          rawTagMap[topic].push(vid);
        }

        // Pass 2: normalize — shorter/cleaner base absorbs longer variants
        // Sort by length ascending (shorter = cleaner base topic name)
        const sortedTopics = Object.keys(rawTagMap).sort(
          (a, b) => a.length - b.length || (rawTagMap[b].length) - (rawTagMap[a].length)
        );
        const tagMap: Record<string, any[]> = {};
        const merged = new Set<string>();

        // Iterate shortest-first: shorter topics become the base name
        for (const topic of sortedTopics) {
          if (merged.has(topic)) continue;
          tagMap[topic] = [...rawTagMap[topic]];

          // Absorb longer topics that contain this shorter topic as whole word
          for (const candidate of sortedTopics) {
            if (candidate === topic || merged.has(candidate)) continue;
            if (candidate.length > topic.length && containsWholeWord(candidate, topic)) {
              tagMap[topic].push(...(rawTagMap[candidate] || []));
              merged.add(candidate);
            }
          }
        }

        for (const [topic, topicVids] of Object.entries(tagMap)) {
          // Skip topics with fewer than 2 videos
          if (topicVids.length < 2) continue;
          const totalViews = topicVids.reduce((s: number, v: any) =>
            s + parseInt(v.statistics?.viewCount || "0", 10), 0);
          const totalEngagement = topicVids.reduce((s: number, v: any) =>
            s + parseInt(v.statistics?.likeCount || "0", 10) +
            parseInt(v.statistics?.commentCount || "0", 10), 0);

          const relatedVideos = topicVids.slice(0, 2).map((v: any) => {
            const channelId = v.snippet?.channelId || "";
            const customUrl = v.snippet?.customUrl; // e.g. @handle
            const channelUrl = customUrl
              ? `https://www.youtube.com/${customUrl}`
              : channelId
                ? `https://www.youtube.com/channel/${channelId}`
                : "";
            return {
              video_id: v.id,
              title: v.snippet?.title || "",
              thumbnail_url: v.snippet?.thumbnails?.high?.url || "",
              url: `https://www.youtube.com/watch?v=${v.id}`,
              channel_title: v.snippet?.channelTitle || "",
              channel_url: channelUrl,
            };
          });

          platformRows.push({
            platform: "youtube",
            country_code: country,
            category,
            topic: topic.slice(0, 200),
            video_count: topicVids.length,
            view_count: totalViews,
            engagement_count: totalEngagement,
            is_new: true, // Will be refined below
            period: 7,
            related_videos: relatedVideos,
            source_url: `https://www.youtube.com/feed/trending?gl=${country}`,
            fetch_date: today,
          });
        }
      }

      // Sort by view_count and assign ranks per country+category
      const byCatCountry: Record<string, any[]> = {};
      for (const row of platformRows) {
        const key = `${row.country_code}_${row.category}`;
        if (!byCatCountry[key]) byCatCountry[key] = [];
        byCatCountry[key].push(row);
      }

      const rankedRows: any[] = [];
      for (const rows of Object.values(byCatCountry)) {
        rows.sort((a: any, b: any) => (b.view_count || 0) - (a.view_count || 0));
        rows.forEach((r: any, i: number) => {
          r.rank = i + 1;
          r.rank_diff = 0;
          rankedRows.push(r);
        });
      }

      // Check for is_new: topic didn't exist in previous fetch
      const { data: prevData } = await supabase
        .from("platform_trends")
        .select("topic, category")
        .eq("platform", "youtube")
        .eq("country_code", country)
        .lt("fetch_date", today)
        .order("fetch_date", { ascending: false })
        .limit(500);

      const prevTopics = new Set(
        (prevData || []).map((r: any) => `${r.category}::${r.topic}`)
      );

      for (const row of rankedRows) {
        row.is_new = !prevTopics.has(`${row.category}::${row.topic}`);
      }

      // Upsert platform_trends
      for (let i = 0; i < rankedRows.length; i += 25) {
        const batch = rankedRows.slice(i, i + 25);
        const { error: ptErr } = await supabase
          .from("platform_trends")
          .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
        if (ptErr) console.error(`platform_trends upsert error for ${country}:`, ptErr.message);
      }

      results[country] = { raw_count: rawRows.length, trends_count: rankedRows.length };
    }

    return new Response(JSON.stringify({ success: true, results }), {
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
