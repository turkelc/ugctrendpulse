import { useState, useEffect } from "react";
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

export function useTrends() {
  const [trends, setTrends] = useState<PlatformTrend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  const applyPlatformTrendFilters = (
    query: any,
    filters: TrendFilters,
    countryCode: string,
    period?: number,
  ) => {
    let nextQuery = query.eq("country_code", countryCode);

    if (typeof period === "number") {
      nextQuery = nextQuery.eq("period", period);
    }

    if (filters.platform === "tiktok") {
      nextQuery = nextQuery.eq("platform", "tiktok");
    } else if (filters.platform === "youtube") {
      nextQuery = nextQuery.eq("platform", "youtube");
    }

    if (filters.industry && filters.industry !== "All Industries" && filters.industry !== "All Categories") {
      nextQuery = nextQuery.eq("category", filters.industry);
    }

    return nextQuery;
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

    const topVideos: any[] = [];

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
      topVideos,
    };
  };

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const countryCode = COUNTRY_MAP[filters.country] || "US";
      const period = parseInt(filters.period, 10);
      const isTikTokOnly = filters.platform === "tiktok";

      let query;

      if (isTikTokOnly) {
        // TikTok: no date filter — data is static until Apify credits restore
        query = supabase
          .from("platform_trends")
          .select("*")
          .eq("platform", "tiktok")
          .eq("country_code", countryCode)
          .eq("period", period)
          .order("rank", { ascending: true })
          .limit(200);
      } else {
        // YouTube / all: find most recent fetch_date
        let dateQuery = supabase
          .from("platform_trends")
          .select("fetch_date")
          .eq("country_code", countryCode)
          .eq("period", period);

        if (filters.platform !== "all") {
          dateQuery = dateQuery.eq("platform", filters.platform);
        } else {
          // For "all", use YouTube's latest date (TikTok added separately)
          dateQuery = dateQuery.eq("platform", "youtube");
        }

        const { data: dateRows, error: dateErr } = await dateQuery
          .order("fetch_date", { ascending: false })
          .limit(1);

        if (dateErr) throw new Error(dateErr.message);

        if (!dateRows || dateRows.length === 0) {
          setTrends([]);
          setError("No trends found for this selection.");
          return;
        }

        const latestDate = dateRows[0].fetch_date;

        if (filters.platform === "all") {
          // Fetch YouTube by date + TikTok without date, merge later
          const [ytRes, ttRes] = await Promise.all([
            applyPlatformTrendFilters(
              supabase.from("platform_trends").select("*"),
              { ...filters, platform: "youtube" },
              countryCode,
              period,
            )
              .eq("fetch_date", latestDate)
              .order("rank", { ascending: true })
              .limit(200),
            supabase
              .from("platform_trends")
              .select("*")
              .eq("platform", "tiktok")
              .eq("country_code", countryCode)
              .eq("period", period)
              .order("rank", { ascending: true })
              .limit(200),
          ]);

          if (ytRes.error) throw new Error(ytRes.error.message);
          if (ttRes.error) throw new Error(ttRes.error.message);

          const combined = [...(ytRes.data || []), ...(ttRes.data || [])];
          processRows(combined, filters, countryCode);
          return;
        }

        query = applyPlatformTrendFilters(
          supabase.from("platform_trends").select("*"),
          filters,
          countryCode,
          period,
        )
          .eq("fetch_date", latestDate)
          .order("rank", { ascending: true })
          .limit(200);
      }

      const { data, error: dbError } = await query;
      if (dbError) throw new Error(dbError.message);
      processRows(data, filters, countryCode);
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
