import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COUNTRIES = ["TR", "US"];
const CATEGORY_IDS = ["1", "2", "10", "15", "17", "19", "20", "22", "23", "24", "25", "26", "27", "28"];

const TAG_BLACKLIST = new Set([
  "funny", "viral", "shorts", "short", "youtube", "video", "trending", "foryou", "fyp",
  "new", "latest", "best", "top", "official", "music", "song", "live", "stream", "gaming",
  "gameplay", "vlog", "daily", "life", "food", "love", "like", "follow",
  "subscribe", "comments", "reaction", "reactions", "review", "trailer", "highlights",
  "compilation", "edit", "reels", "tiktok", "instagram", "social", "media",
  "content", "creator", "2024", "2025", "2026", "game", "mobile",
  "oyun", "türkçe", "eğlenceli", "izliyor", "oynuyor", "yayın", "eğlence",
  "komik", "izle", "videoları", "türkiye", "ama", "animasyon", "mod",
  "parodileri", "kerem", "komiser", "efekan", "türk", "yeni", "en", "iyi",
  "nasıl", "nedir", "ile", "için", "vs", "karşı",
  "entertainment", "people & blogs", "sports", "comedy", "education",
  "news & politics", "how-to & style", "film & animation",
  "science & technology", "travel & events", "autos & vehicles",
  "pets & animals",
  "haber", "haberleri", "haberler", "son", "dakika", "now", "film", "dizi",
  "komedi", "korku", "kesit", "kesitleri", "bölüm", "fragman",
  "breaking", "update", "today", "watch", "clip", "clips", "news",
  "gündem", "özel", "ana", "atv", "trt", "fox", "cnn", "bbc", "nbc", "cbs", "abc",
]);

const CATEGORY_MAP: Record<string, string> = {
  "1": "Film & Animation", "2": "Autos & Vehicles", "10": "Music",
  "15": "Pets & Animals", "17": "Sports", "19": "Travel & Events",
  "20": "Gaming", "22": "People & Blogs", "23": "Comedy",
  "24": "Entertainment", "25": "News & Politics", "26": "How-to & Style",
  "27": "Education", "28": "Science & Technology",
};

function stripPunctuation(s: string): string {
  return s.replace(/[.\-_…!?,:;'"()[\]{}#@*+=/\\|<>~`^%$&]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function containsWholeWord(tag: string, base: string): boolean {
  const cleanTag = stripPunctuation(tag);
  const cleanBase = stripPunctuation(base);
  const escaped = cleanBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`, 'iu').test(cleanTag);
}

function containsBlacklistedWord(tag: string): boolean {
  return stripPunctuation(tag).split(/\s+/).some(w => TAG_BLACKLIST.has(w));
}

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
    const PERIODS = [7, 14, 30];
    const results: Record<string, any> = {};

    for (const country of COUNTRIES) {
      console.log(`Fetching YouTube trends for ${country} by category...`);
      let allItems: any[] = [];

      // Fetch per category — up to 2 pages (100 videos) per category
      for (const catId of CATEGORY_IDS) {
        const catName = CATEGORY_MAP[catId] || catId;
        let catItems: any[] = [];
        let nextPageToken: string | undefined = undefined;

        for (let page = 0; page < 2; page++) {
          let url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=${country}&videoCategoryId=${catId}&maxResults=50&key=${YOUTUBE_API_KEY}`;
          if (nextPageToken) url += `&pageToken=${nextPageToken}`;

          try {
            const resp = await fetch(url);
            if (!resp.ok) {
              const errText = await resp.text();
              console.error(`YouTube API error ${country}/${catName} page ${page}: ${resp.status} ${errText}`);
              break;
            }
            const data = await resp.json();
            const pageItems = data.items || [];
            catItems = catItems.concat(pageItems);
            nextPageToken = data.nextPageToken;
            if (!nextPageToken) break; // no more pages
          } catch (e) {
            console.error(`Fetch error ${country}/${catName} page ${page}:`, e.message);
            break;
          }
        }

        console.log(`  ${catName}: ${catItems.length} videos`);
        allItems = allItems.concat(catItems);
      }

      console.log(`Total ${allItems.length} videos for ${country}`);

      // Deduplicate by video_id
      const seen = new Set<string>();
      const items = allItems.filter(item => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      console.log(`${items.length} unique videos for ${country}`);

      if (items.length === 0) {
        results[country] = { error: "No videos fetched" };
        continue;
      }

      // Upsert raw videos (today's fetch)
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

      for (let i = 0; i < rawRows.length; i += 25) {
        const batch = rawRows.slice(i, i + 25);
        const { error: rawErr } = await supabase
          .from("youtube_trends_raw")
          .upsert(batch, { onConflict: "video_id" });
        if (rawErr) console.error(`Raw upsert error for ${country}:`, rawErr.message);
      }

      const countryResults: Record<number, any> = {};

      for (const period of PERIODS) {
        const sinceDate = new Date(Date.now() - period * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
        console.log(`Aggregating period=${period} from ${sinceDate} to ${today} for ${country}...`);

        let allRawVideos: any[] = [];
        let from = 0;
        const PAGE_SIZE = 1000;
        while (true) {
          const { data: rawPage, error: rawFetchErr } = await supabase
            .from("youtube_trends_raw")
            .select("*")
            .eq("country_code", country)
            .gte("fetch_date", sinceDate)
            .range(from, from + PAGE_SIZE - 1);
          if (rawFetchErr) {
            console.error(`Raw fetch error for ${country} period=${period}:`, rawFetchErr.message);
            break;
          }
          if (!rawPage || rawPage.length === 0) break;
          allRawVideos = allRawVideos.concat(rawPage);
          if (rawPage.length < PAGE_SIZE) break;
          from += PAGE_SIZE;
        }

        const rawByVideoId = new Map<string, any>();
        for (const rv of allRawVideos) {
          const existing = rawByVideoId.get(rv.video_id);
          if (!existing || rv.fetch_date > existing.fetch_date) {
            rawByVideoId.set(rv.video_id, rv);
          }
        }
        const uniqueRawVideos = Array.from(rawByVideoId.values());
        console.log(`  ${uniqueRawVideos.length} unique raw videos over ${period} days for ${country}`);

        const categoryGroups: Record<string, any[]> = {};
        for (const rv of uniqueRawVideos) {
          const catName = CATEGORY_MAP[rv.category_id] || "Other";
          if (!categoryGroups[catName]) categoryGroups[catName] = [];
          categoryGroups[catName].push(rv);
        }

        const platformRows: any[] = [];

        for (const [category, vids] of Object.entries(categoryGroups)) {
          const rawTagMap: Record<string, any[]> = {};
          const categoryLower = category.toLowerCase();
          for (const vid of vids) {
            const tags: string[] = Array.isArray(vid.tags) ? vid.tags : [];
            let topic = "";
            if (tags.length > 0) {
              const meaningfulTag = tags.find((t: string) => {
                const lower = t.toLowerCase().trim();
                return lower.length > 2 && lower.length < 50 && !containsBlacklistedWord(lower) && lower !== categoryLower;
              });
              if (meaningfulTag) topic = meaningfulTag.toLowerCase();
            }
            if (!topic) continue;
            if (!rawTagMap[topic]) rawTagMap[topic] = [];
            rawTagMap[topic].push(vid);
          }

          const sortedTopics = Object.keys(rawTagMap).sort(
            (a, b) => a.length - b.length || (rawTagMap[b].length) - (rawTagMap[a].length)
          );
          const tagMap: Record<string, any[]> = {};
          const merged = new Set<string>();

          for (const topic of sortedTopics) {
            if (merged.has(topic)) continue;
            tagMap[topic] = [...rawTagMap[topic]];
            for (const candidate of sortedTopics) {
              if (candidate === topic || merged.has(candidate)) continue;
              if (candidate.length > topic.length && containsWholeWord(candidate, topic)) {
                tagMap[topic].push(...(rawTagMap[candidate] || []));
                merged.add(candidate);
              }
            }
          }

          for (const [topic, topicVids] of Object.entries(tagMap)) {
            if (topicVids.length < 2) continue;
            const totalViews = topicVids.reduce((s: number, v: any) =>
              s + Number(v.view_count || 0), 0);
            const totalEngagement = topicVids.reduce((s: number, v: any) =>
              s + Number(v.like_count || 0) + Number(v.comment_count || 0), 0);

            const relatedVideos = topicVids.slice(0, 3).map((v: any) => {
              const channelTitle = v.channel_title || "";
              const channelUrl = channelTitle
                ? `https://www.youtube.com/results?search_query=${encodeURIComponent(channelTitle)}`
                : "";
              return {
                video_id: v.video_id,
                title: v.title || "",
                thumbnail_url: v.thumbnail_url || "",
                url: `https://www.youtube.com/watch?v=${v.video_id}`,
                channel_title: channelTitle,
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
              is_new: true,
              period,
              related_videos: relatedVideos,
              source_url: `https://www.youtube.com/feed/trending?gl=${country}`,
              fetch_date: today,
            });
          }
        }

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

        const { data: prevData } = await supabase
          .from("platform_trends")
          .select("topic, category")
          .eq("platform", "youtube")
          .eq("country_code", country)
          .eq("period", period)
          .lt("fetch_date", today)
          .order("fetch_date", { ascending: false })
          .limit(500);

        const prevTopics = new Set(
          (prevData || []).map((r: any) => `${r.category}::${r.topic}`)
        );

        for (const row of rankedRows) {
          row.is_new = !prevTopics.has(`${row.category}::${row.topic}`);
        }

        // Delete existing youtube records for this country+period+date
        await supabase
          .from("platform_trends")
          .delete()
          .eq("platform", "youtube")
          .eq("country_code", country)
          .eq("period", period)
          .eq("fetch_date", today);

        for (let i = 0; i < rankedRows.length; i += 25) {
          const batch = rankedRows.slice(i, i + 25);
          const { error: ptErr } = await supabase
            .from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
          if (ptErr) console.error(`platform_trends upsert error ${country} period=${period}:`, ptErr.message);
        }

        const catBreakdown: Record<string, number> = {};
        for (const row of rankedRows) {
          catBreakdown[row.category] = (catBreakdown[row.category] || 0) + 1;
        }

        countryResults[period] = {
          unique_raw_videos: uniqueRawVideos.length,
          trends_count: rankedRows.length,
          category_breakdown: catBreakdown,
        };
      }

      results[country] = {
        raw_fetched_today: rawRows.length,
        periods: countryResults,
      };

      // Fetch all raw videos from last 7 days for this country
      let allRawVideos: any[] = [];
      let from = 0;
      const PAGE_SIZE = 1000;
      while (true) {
        const { data: rawPage, error: rawFetchErr } = await supabase
          .from("youtube_trends_raw")
          .select("*")
          .eq("country_code", country)
          .gte("fetch_date", sevenDaysAgo)
          .range(from, from + PAGE_SIZE - 1);
        if (rawFetchErr) {
          console.error(`Raw fetch error for ${country}:`, rawFetchErr.message);
          break;
        }
        if (!rawPage || rawPage.length === 0) break;
        allRawVideos = allRawVideos.concat(rawPage);
        if (rawPage.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      // Deduplicate raw videos by video_id (keep latest)
      const rawByVideoId = new Map<string, any>();
      for (const rv of allRawVideos) {
        const existing = rawByVideoId.get(rv.video_id);
        if (!existing || rv.fetch_date > existing.fetch_date) {
          rawByVideoId.set(rv.video_id, rv);
        }
      }
      const uniqueRawVideos = Array.from(rawByVideoId.values());
      console.log(`  ${uniqueRawVideos.length} unique raw videos over 7 days for ${country}`);

      // Group by category
      const categoryGroups: Record<string, any[]> = {};
      for (const rv of uniqueRawVideos) {
        const catName = CATEGORY_MAP[rv.category_id] || "Other";
        if (!categoryGroups[catName]) categoryGroups[catName] = [];
        categoryGroups[catName].push(rv);
      }

      const platformRows: any[] = [];

      for (const [category, vids] of Object.entries(categoryGroups)) {
        const rawTagMap: Record<string, any[]> = {};
        const categoryLower = category.toLowerCase();
        for (const vid of vids) {
          const tags: string[] = Array.isArray(vid.tags) ? vid.tags : [];
          let topic = "";
          if (tags.length > 0) {
            const meaningfulTag = tags.find((t: string) => {
              const lower = t.toLowerCase().trim();
              return lower.length > 2 && lower.length < 50 && !containsBlacklistedWord(lower) && lower !== categoryLower;
            });
            if (meaningfulTag) topic = meaningfulTag.toLowerCase();
          }
          if (!topic) continue;
          if (!rawTagMap[topic]) rawTagMap[topic] = [];
          rawTagMap[topic].push(vid);
        }

        const sortedTopics = Object.keys(rawTagMap).sort(
          (a, b) => a.length - b.length || (rawTagMap[b].length) - (rawTagMap[a].length)
        );
        const tagMap: Record<string, any[]> = {};
        const merged = new Set<string>();

        for (const topic of sortedTopics) {
          if (merged.has(topic)) continue;
          tagMap[topic] = [...rawTagMap[topic]];
          for (const candidate of sortedTopics) {
            if (candidate === topic || merged.has(candidate)) continue;
            if (candidate.length > topic.length && containsWholeWord(candidate, topic)) {
              tagMap[topic].push(...(rawTagMap[candidate] || []));
              merged.add(candidate);
            }
          }
        }

        for (const [topic, topicVids] of Object.entries(tagMap)) {
          if (topicVids.length < 2) continue;
          const totalViews = topicVids.reduce((s: number, v: any) =>
            s + Number(v.view_count || 0), 0);
          const totalEngagement = topicVids.reduce((s: number, v: any) =>
            s + Number(v.like_count || 0) + Number(v.comment_count || 0), 0);

          const relatedVideos = topicVids.slice(0, 3).map((v: any) => {
            const channelTitle = v.channel_title || "";
            // Raw table doesn't have channelId/customUrl, construct from channel_title
            const channelUrl = channelTitle
              ? `https://www.youtube.com/results?search_query=${encodeURIComponent(channelTitle)}`
              : "";
            return {
              video_id: v.video_id,
              title: v.title || "",
              thumbnail_url: v.thumbnail_url || "",
              url: `https://www.youtube.com/watch?v=${v.video_id}`,
              channel_title: channelTitle,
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
            is_new: true,
            period: 7,
            related_videos: relatedVideos,
            source_url: `https://www.youtube.com/feed/trending?gl=${country}`,
            fetch_date: today,
          });
        }
      }

      // Rank per country+category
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

      // Check is_new against previous dates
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

      // Delete old youtube records for this country+date, then insert
      await supabase
        .from("platform_trends")
        .delete()
        .eq("platform", "youtube")
        .eq("country_code", country)
        .eq("fetch_date", today);

      for (let i = 0; i < rankedRows.length; i += 25) {
        const batch = rankedRows.slice(i, i + 25);
        const { error: ptErr } = await supabase
          .from("platform_trends")
          .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
        if (ptErr) console.error(`platform_trends upsert error for ${country}:`, ptErr.message);
      }

      // Category breakdown for results
      const catBreakdown: Record<string, number> = {};
      for (const row of rankedRows) {
        catBreakdown[row.category] = (catBreakdown[row.category] || 0) + 1;
      }

      results[country] = {
        raw_fetched_today: rawRows.length,
        raw_7day_unique: uniqueRawVideos.length,
        trends_count: rankedRows.length,
        category_breakdown: catBreakdown,
      };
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
