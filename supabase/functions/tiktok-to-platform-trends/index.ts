import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  type CategoryState,
  needsAiCategory,
  newCategoryState,
  resolveTopicCategories,
} from "../_shared/category-classifier.ts";
import { computeRelatedTags, extractHashtags } from "../_shared/related-tags.ts";
import { mergeTopicRows } from "../_shared/topic-name.ts";
import { topicKey, usTopicKeys } from "../_shared/us-topics.ts";
import { createLimiter, isStoredThumb, saveThumbnail } from "../_shared/thumbnails.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

function mapCategory(industryName: string | null): string {
  const raw = industryName || "General";
  return TIKTOK_CATEGORY_MAP[raw] || raw;
}

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");

// Only default categories are replaced — Apify's specific categories stay as-is.
async function applyAiCategories(
  supabase: any,
  rows: any[],
  state: CategoryState,
): Promise<void> {
  const defaults = rows.filter((r) => needsAiCategory(r.category));
  // Saved categories still apply everywhere, but Gemini is asked only about
  // topics with a US row. A shared US/TR topic keeps one category on both rows.
  await resolveTopicCategories(
    supabase, GEMINI_API_KEY, defaults.map((r) => r.topic), state, Infinity, usTopicKeys(rows),
  );
  for (const row of defaults) {
    row.category = state.cache.get(topicKey(row.topic)) ?? row.category;
  }
}

/** Related hashtags: tags that appear in at least 2 of the hashtag's own saved videos. */
function buildRelatedTags(row: any): string[] | null {
  const vids = Array.isArray(row.top_videos) ? row.top_videos : [];
  const tags = computeRelatedTags(
    row.hashtag,
    vids.map((v: any, i: number) => ({
      id: String(v?.id || v?.url || i),
      tags: [...(Array.isArray(v?.hashtags) ? v.hashtags : []), ...extractHashtags(v?.desc)],
    })),
  );
  return tags.length > 0 ? tags : null;
}

/**
 * Creator pictures (shown when a hashtag has no videos) are signed TikTok links
 * that expire, so they are copied to storage; a picture that cannot be saved is
 * left empty and the card shows its placeholder.
 */
async function storeCreatorPictures(supabase: any, rows: any[], cache: Map<string, Promise<string>>, stats: Record<string, number>) {
  const limit = createLimiter(8);
  const jobs: Promise<void>[] = [];
  for (const row of rows) {
    for (const v of Array.isArray(row.related_videos) ? row.related_videos : []) {
      if (v.video_id) continue; // a real video: its cover was saved at scrape time
      const src = v.avatar || v.thumbnail_url || "";
      if (!src || isStoredThumb(src)) continue;
      const handle = String(v.profileUrl || v.url || "").match(/@([^\/?#]+)/)?.[1] || v.nickName || "";
      const id = handle.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 60);
      jobs.push((async () => {
        let url = "";
        if (id.replace(/_/g, "")) {
          if (!cache.has(id)) {
            cache.set(id, limit(async () => {
              const res = await saveThumbnail(supabase, "tiktok-creators", id, src);
              stats[res.status] = (stats[res.status] || 0) + 1;
              if (!res.url && (stats.failed || 0) <= 5) console.error(`creator picture not saved (@${id}): ${res.reason}`);
              return res.url ?? "";
            }));
          }
          url = await cache.get(id)!;
        }
        v.avatar = url;
        v.thumbnail_url = url;
      })());
    }
  }
  await Promise.all(jobs);
}

function buildRelatedVideos(row: any): any[] | null {
  const topVideos = row.top_videos;
  if (Array.isArray(topVideos) && topVideos.length > 0) {
    return topVideos.map((v: any) => ({
      video_id: v.video_id || v.id || "",
      title: v.title || "",
      thumbnail_url: v.thumbnail_url || v.cover || "",
      url: v.url || v.video_url || "",
      channel_title: v.channel_title || v.author || "",
      channel_url: v.channel_url || "",
      avatar: v.avatar || "",
      nickName: v.nickName || v.author || "",
      profileUrl: v.profileUrl || "",
    }));
  }

  const creators = row.related_creators;
  if (Array.isArray(creators) && creators.length > 0) {
    return creators.map((c: any) => ({
      video_id: "",
      title: "",
      thumbnail_url: c.avatar || c.cover || "",
      url: c.profileUrl || c.tiktokUrl || "",
      channel_title: c.nickName || c.nickname || "",
      channel_url: c.profileUrl || c.tiktokUrl || "",
      avatar: c.avatar || c.cover || "",
      nickName: c.nickName || c.nickname || "",
      profileUrl: c.profileUrl || c.tiktokUrl || "",
    }));
  }

  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const results: Record<string, any> = {};
    const categoryState = newCategoryState();
    const pictureCache = new Map<string, Promise<string>>();
    const pictureStats: Record<string, number> = {};

    async function fetchTikTokRows(filters: Record<string, any>): Promise<any[]> {
      let all: any[] = [];
      let from = 0;
      const PAGE = 1000;
      while (true) {
        let q = supabase.from("tiktok_trends").select("*");
        for (const [k, v] of Object.entries(filters)) {
          q = q.eq(k, v);
        }
        const { data, error } = await q.order("id", { ascending: true }).range(from, from + PAGE - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        all = all.concat(data);
        if (data.length < PAGE) break;
        from += PAGE;
      }
      // Clean names; variants of one hashtag on the same list and day become one row.
      return mergeTopicRows(all, "hashtag", (r) => `${r.hashtag}|${r.country_code}|${r.period}|${r.fetch_date}`);
    }

    async function getDistinctFetchDates(period: number): Promise<string[]> {
      const { data, error } = await supabase
        .from("tiktok_trends")
        .select("fetch_date")
        .eq("period", period)
        .order("fetch_date", { ascending: false });
      if (error) throw error;
      const unique = [...new Set((data || []).map((r: any) => r.fetch_date))];
      return unique;
    }

    function toPlatformRows(rows: any[], period: number, fetchDate: string): any[] {
      return rows.map((row: any, idx: number) => ({
        platform: "tiktok",
        country_code: row.country_code,
        topic: row.hashtag,
        category: mapCategory(row.industry_name),
        rank: row.rank || idx + 1,
        rank_diff: row.rank_diff || null,
        video_count: row.video_count || 0,
        view_count: row.view_count || 0,
        engagement_count: null,
        is_new: row.is_new || false,
        period,
        trending_histogram: row.trending_histogram || null,
        related_videos: buildRelatedVideos(row),
        related_tags: buildRelatedTags(row),
        source_url: row.tiktok_url || null,
        fetch_date: fetchDate,
      }));
    }

    {
      const dates = await getDistinctFetchDates(7);
      if (dates.length > 0) {
        const maxDate = dates[0];
        const rows = await fetchTikTokRows({ period: 7, fetch_date: maxDate });
        const platformRows = toPlatformRows(rows, 7, maxDate);

        await applyAiCategories(supabase, platformRows, categoryState);
        await storeCreatorPictures(supabase, platformRows, pictureCache, pictureStats);

        await supabase.from("platform_trends").delete()
          .eq("platform", "tiktok").eq("period", 7).eq("fetch_date", maxDate);

        let upserted = 0;
        for (let i = 0; i < platformRows.length; i += 50) {
          const batch = platformRows.slice(i, i + 50);
          const { error } = await supabase.from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
          if (error) throw error;
          upserted += batch.length;
        }
        results["period_7"] = { fetch_date: maxDate, upserted };
      }
    }

    {
      const dates = await getDistinctFetchDates(30);
      if (dates.length > 0) {
        const maxDate = dates[0];
        const rows = await fetchTikTokRows({ period: 30, fetch_date: maxDate });
        const platformRows = toPlatformRows(rows, 30, maxDate);

        await applyAiCategories(supabase, platformRows, categoryState);
        await storeCreatorPictures(supabase, platformRows, pictureCache, pictureStats);

        await supabase.from("platform_trends").delete()
          .eq("platform", "tiktok").eq("period", 30).eq("fetch_date", maxDate);

        let upserted = 0;
        for (let i = 0; i < platformRows.length; i += 50) {
          const batch = platformRows.slice(i, i + 50);
          const { error } = await supabase.from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
          if (error) throw error;
          upserted += batch.length;
        }
        results["period_30"] = { fetch_date: maxDate, upserted };
      }
    }

    {
      const dates7 = await getDistinctFetchDates(7);
      if (dates7.length >= 2) {
        const date1 = dates7[0];
        const date2 = dates7[1];
        const fetchDate = date1;

        const [rows1, rows2] = await Promise.all([
          fetchTikTokRows({ period: 7, fetch_date: date1 }),
          fetchTikTokRows({ period: 7, fetch_date: date2 }),
        ]);

        const aggMap = new Map<string, any>();

        for (const row of [...rows1, ...rows2]) {
          const key = `${row.hashtag}||${row.country_code}`;
          const existing = aggMap.get(key);
          if (existing) {
            existing.video_count += (row.video_count || 0);
            existing.view_count += (row.view_count || 0);
            existing.ranks.push(row.rank || 0);
            if (!existing.has_recent) {
              existing.trending_histogram = row.trending_histogram || existing.trending_histogram;
              existing.top_videos = row.top_videos || existing.top_videos;
              existing.related_creators = row.related_creators || existing.related_creators;
              existing.tiktok_url = row.tiktok_url || existing.tiktok_url;
              existing.is_new = row.is_new || existing.is_new;
              existing.rank_diff = row.rank_diff;
            }
          } else {
            const isRecent = row.fetch_date === date1;
            aggMap.set(key, {
              hashtag: row.hashtag,
              country_code: row.country_code,
              industry_name: row.industry_name,
              video_count: row.video_count || 0,
              view_count: row.view_count || 0,
              ranks: [row.rank || 0],
              trending_histogram: row.trending_histogram,
              top_videos: row.top_videos,
              related_creators: row.related_creators,
              tiktok_url: row.tiktok_url,
              is_new: row.is_new || false,
              rank_diff: row.rank_diff,
              has_recent: isRecent,
            });
          }
        }

        const platformRows: any[] = [];
        const countryGroups = new Map<string, any[]>();
        for (const entry of aggMap.values()) {
          const avgRank = Math.round(entry.ranks.reduce((a: number, b: number) => a + b, 0) / entry.ranks.length);
          entry.avg_rank = avgRank;
          entry.score = entry.video_count * Math.log10(entry.view_count + 1);
          
          const cc = entry.country_code;
          if (!countryGroups.has(cc)) countryGroups.set(cc, []);
          countryGroups.get(cc)!.push(entry);
        }

        for (const [, items] of countryGroups) {
          items.sort((a: any, b: any) => b.score - a.score);
          items.forEach((entry: any, idx: number) => {
            platformRows.push({
              platform: "tiktok",
              country_code: entry.country_code,
              topic: entry.hashtag,
              category: mapCategory(entry.industry_name),
              rank: idx + 1,
              rank_diff: entry.rank_diff || null,
              video_count: entry.video_count,
              view_count: entry.view_count,
              engagement_count: null,
              is_new: entry.is_new,
              period: 14,
              trending_histogram: entry.trending_histogram || null,
              related_videos: buildRelatedVideos(entry),
              related_tags: buildRelatedTags(entry),
              source_url: entry.tiktok_url || null,
              fetch_date: fetchDate,
            });
          });
        }

        await supabase.from("platform_trends").delete()
          .eq("platform", "tiktok").eq("period", 14).eq("fetch_date", fetchDate);

        await applyAiCategories(supabase, platformRows, categoryState);
        await storeCreatorPictures(supabase, platformRows, pictureCache, pictureStats);

        let upserted = 0;
        for (let i = 0; i < platformRows.length; i += 50) {
          const batch = platformRows.slice(i, i + 50);
          const { error } = await supabase.from("platform_trends")
            .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
          if (error) throw error;
          upserted += batch.length;
        }
        results["period_14"] = { fetch_dates: [date1, date2], upserted };
      }
    }

    console.log("tiktok-to-platform-trends categories", JSON.stringify(categoryState.stats), "creator pictures", JSON.stringify(pictureStats));
    return new Response(JSON.stringify({ success: true, results, categories: categoryState.stats, creator_pictures: pictureStats }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Fatal error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
