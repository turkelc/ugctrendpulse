import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PlatformTrend, TrendFilters, Platform } from "@/types/trends";

const COUNTRY_MAP: Record<string, string> = {
  "United States": "US",
  "Turkey": "TR",
  "Israel": "IL",
  "United Kingdom": "GB",
  "Germany": "DE",
};

const SCRIPT_RULES = [
  {
    pattern: /\p{Script=Cyrillic}/u,
    allowedCountries: new Set(["RU", "UA", "BY", "KZ"]),
  },
  {
    pattern: /\p{Script=Arabic}/u,
    allowedCountries: new Set(["SA", "AE", "EG", "IR", "IQ", "JO", "LB", "MA", "DZ", "TN", "QA", "KW", "OM", "BH", "YE", "SY", "PS"]),
  },
  {
    pattern: /\p{Script=Hebrew}/u,
    allowedCountries: new Set(["IL"]),
  },
] as const;

const isTopicAllowedForCountry = (topic: unknown, countryCode: string) => {
  if (typeof topic !== "string" || !topic.trim()) return false;
  return SCRIPT_RULES.every(
    ({ pattern, allowedCountries }) => !pattern.test(topic) || allowedCountries.has(countryCode),
  );
};

const normalizeTrendingHistogram = (histogram: unknown): number[] => {
  if (!Array.isArray(histogram)) return [];
  return histogram
    .map((item) => {
      if (typeof item === "number") return item;
      if (item && typeof item === "object" && "value" in item && typeof (item as any).value === "number")
        return (item as any).value;
      return null;
    })
    .filter((v): v is number => v !== null);
};

export function useTrends() {
  const [trends, setTrends] = useState<PlatformTrend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  const fetchCategories = async (countryCode: string, platform: Platform) => {
    let query = supabase
      .from("platform_trends")
      .select("category")
      .eq("country_code", countryCode);

    if (platform !== "all") {
      query = query.eq("platform", platform);
    }

    const { data } = await query;
    if (data) {
      const unique = [...new Set(data.map((r) => r.category).filter(Boolean))] as string[];
      unique.sort();
      setCategories(unique);
    }
  };

  const mapRow = (row: any): PlatformTrend => {
    const relatedEntries = Array.isArray(row.related_videos) ? (row.related_videos as any[]) : [];
    const isTikTokVideoEntry = (entry: any) =>
      typeof entry?.url === "string" && entry.url.includes("/video/");

    const relatedVideos = relatedEntries
      .filter((entry) => row.platform !== "tiktok" || isTikTokVideoEntry(entry))
      .map((v: any) => ({
        video_id: v.video_id ?? v.id ?? "",
        title: v.title ?? v.desc ?? "",
        thumbnail_url: v.thumbnail_url ?? v.cover ?? v.avatar ?? "",
        url: v.url ?? "",
        channel_title: v.channel_title ?? v.author ?? v.nickName ?? "",
        channel_url: v.channel_url ?? v.profileUrl ?? "",
        avatar: v.avatar ?? "",
        nickName: v.nickName ?? v.channel_title ?? v.author ?? "",
        profileUrl: v.profileUrl ?? v.channel_url ?? v.url ?? "",
      }));

    const relatedCreators = row.platform === "tiktok"
      ? relatedEntries
          .filter((entry) => !isTikTokVideoEntry(entry) && (entry.avatar || entry.profileUrl || entry.nickName))
          .map((c: any) => ({
            avatar: c.avatar ?? c.thumbnail_url ?? c.cover ?? "",
            nickName: c.nickName ?? c.channel_title ?? c.author ?? "",
            profileUrl: c.profileUrl ?? c.channel_url ?? c.url ?? "",
          }))
      : [];

    return {
      rank: row.rank ?? 0,
      platform: row.platform ?? "tiktok",
      topic: row.topic ?? "",
      category: row.category ?? "General",
      videoCount: row.video_count ?? 0,
      viewCount: Number(row.view_count ?? 0),
      engagementCount: Number(row.engagement_count ?? 0),
      isNew: row.is_new ?? false,
      sourceUrl: row.source_url ?? "",
      trendingHistogram: normalizeTrendingHistogram(row.trending_histogram),
      relatedVideos,
      relatedCreators,
      topVideos: [],
    };
  };

  /** Aggregate YouTube rows by topic across date range, build rank history */
  const aggregateYouTubeByDateRange = (rows: any[]): any[] => {
    const topicMap = new Map<string, {
      rows: any[];
      totalViews: number;
      totalVideos: number;
      totalEngagement: number;
      rankHistory: { date: string; rank: number }[];
    }>();

    for (const row of rows) {
      const key = `${row.topic}||${row.category}`;
      if (!topicMap.has(key)) {
        topicMap.set(key, { rows: [], totalViews: 0, totalVideos: 0, totalEngagement: 0, rankHistory: [] });
      }
      const entry = topicMap.get(key)!;
      entry.rows.push(row);
      entry.totalViews += Number(row.view_count ?? 0);
      entry.totalVideos += (row.video_count ?? 0);
      entry.totalEngagement += Number(row.engagement_count ?? 0);
      entry.rankHistory.push({ date: row.fetch_date, rank: row.rank ?? 0 });
    }

    // Build aggregated rows sorted by total views
    const aggregated = [...topicMap.entries()]
      .sort((a, b) => b[1].totalViews - a[1].totalViews)
      .map(([_key, entry], idx) => {
        // Use the most recent row as the base for related_videos etc.
        const latest = entry.rows.sort((a: any, b: any) =>
          (b.fetch_date || "").localeCompare(a.fetch_date || "")
        )[0];

        const rankHistory = entry.rankHistory.sort((a, b) => a.date.localeCompare(b.date));

        return {
          ...latest,
          rank: idx + 1,
          view_count: entry.totalViews,
          video_count: entry.totalVideos,
          engagement_count: entry.totalEngagement,
          trending_histogram: rankHistory, // Repurpose as rank history
        };
      });

    return aggregated;
  };

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const countryCode = COUNTRY_MAP[filters.country] || "US";
      const days = parseInt(filters.period, 10);
      const isTikTokOnly = filters.platform === "tiktok";

      if (isTikTokOnly) {
        // TikTok: still uses period column directly
        const { data, error: dbError } = await supabase
          .from("platform_trends")
          .select("*")
          .eq("platform", "tiktok")
          .eq("country_code", countryCode)
          .eq("period", days)
          .order("rank", { ascending: true })
          .limit(200);

        if (dbError) throw new Error(dbError.message);
        processRows(data, filters, countryCode);
        return;
      }

      // YouTube / all: query by date range
      const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0];

      if (filters.platform === "all") {
        // Fetch YouTube by date range + TikTok by period
        const [ytRes, ttRes] = await Promise.all([
          (() => {
            let q = supabase
              .from("platform_trends")
              .select("*")
              .eq("platform", "youtube")
              .eq("country_code", countryCode)
              .gte("fetch_date", sinceDate)
              .order("rank", { ascending: true })
              .limit(1000);
            if (filters.industry && filters.industry !== "All Industries" && filters.industry !== "All Categories") {
              q = q.eq("category", filters.industry);
            }
            return q;
          })(),
          supabase
            .from("platform_trends")
            .select("*")
            .eq("platform", "tiktok")
            .eq("country_code", countryCode)
            .eq("period", days)
            .order("rank", { ascending: true })
            .limit(200),
        ]);

        if (ytRes.error) throw new Error(ytRes.error.message);
        if (ttRes.error) throw new Error(ttRes.error.message);

        // Aggregate YouTube rows across date range
        const ytAggregated = aggregateYouTubeByDateRange(ytRes.data || []);
        const combined = [...ytAggregated, ...(ttRes.data || [])];
        processRows(combined, filters, countryCode);
        return;
      }

      // YouTube only: fetch by date range
      let query = supabase
        .from("platform_trends")
        .select("*")
        .eq("platform", "youtube")
        .eq("country_code", countryCode)
        .gte("fetch_date", sinceDate)
        .order("rank", { ascending: true })
        .limit(1000);

      if (filters.industry && filters.industry !== "All Industries" && filters.industry !== "All Categories") {
        query = query.eq("category", filters.industry);
      }

      const { data, error: dbError } = await query;
      if (dbError) throw new Error(dbError.message);

      // Aggregate across date range
      const aggregated = aggregateYouTubeByDateRange(data || []);
      processRows(aggregated, filters, countryCode);
    } catch (err) {
      console.error("Error fetching trends:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch trends");
      setTrends([]);
    } finally {
      setIsLoading(false);
    }
  };

  const processRows = (data: any[] | null, filters: TrendFilters, countryCode: string) => {
    let rows = data;
    if (!rows || rows.length === 0) {
      setTrends([]);
      setError("No trends found for this selection.");
      return;
    }

    rows = rows.filter((row) => {
      if (row.country_code !== countryCode) return false;
      if (filters.platform !== "all" && row.platform !== filters.platform) return false;
      if (row.platform === "tiktok" && !isTopicAllowedForCountry(row.topic, row.country_code ?? countryCode)) {
        return false;
      }
      return true;
    });

    if (rows.length === 0) {
      setTrends([]);
      setError("No trends found for this selection.");
      return;
    }

    let mapped = rows.map(mapRow);

    if (filters.onlyNew) {
      mapped = mapped.filter((t) => t.isNew);
    }

    mapped = mapped.map((t, i) => ({ ...t, rank: i + 1 }));
    setTrends(mapped.slice(0, 50));
  };

  return { trends, isLoading, error, analyzeTrends, categories, fetchCategories };
}
