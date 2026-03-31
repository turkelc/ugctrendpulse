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

export function useTrends() {
  const [trends, setTrends] = useState<PlatformTrend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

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
    const relatedVideos = Array.isArray(row.related_videos)
      ? (row.related_videos as any[]).map((v: any) => ({
          video_id: v.video_id ?? v.id ?? "",
          title: v.title ?? "",
          thumbnail_url: v.thumbnail_url ?? v.cover ?? "",
          url: v.url ?? "",
          channel_title: v.channel_title ?? v.nickName ?? "",
          channel_url: v.channel_url ?? v.profileUrl ?? "",
        }))
      : [];

    // For tiktok rows from platform_trends, related_videos may contain creator data
    const relatedCreators = row.platform === "tiktok" && Array.isArray(row.related_videos)
      ? (row.related_videos as any[]).map((c: any) => ({
          avatar: c.avatar ?? c.thumbnail_url ?? "",
          nickName: c.nickName ?? c.channel_title ?? "",
          profileUrl: c.profileUrl ?? c.channel_url ?? "",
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
      const today = new Date().toISOString().split("T")[0];

      let query = supabase
        .from("platform_trends")
        .select("*")
        .eq("country_code", countryCode)
        .eq("period", period)
        .eq("fetch_date", today)
        .order("rank", { ascending: true })
        .limit(200);

      if (filters.platform !== "all") {
        query = query.eq("platform", filters.platform);
      }

      if (filters.industry && filters.industry !== "All Industries" && filters.industry !== "All Categories") {
        query = query.eq("category", filters.industry);
      }

      const { data, error: dbError } = await query;
      if (dbError) throw new Error(dbError.message);

      let rows = data;

      // Fallback to latest date if no today data
      if (!rows || rows.length === 0) {
        let fbQuery = supabase
          .from("platform_trends")
          .select("*")
          .eq("country_code", countryCode)
          .eq("period", period)
          .order("fetch_date", { ascending: false })
          .order("rank", { ascending: true })
          .limit(200);

        if (filters.platform !== "all") {
          fbQuery = fbQuery.eq("platform", filters.platform);
        }
        if (filters.industry && filters.industry !== "All Industries" && filters.industry !== "All Categories") {
          fbQuery = fbQuery.eq("category", filters.industry);
        }

        const { data: fbData, error: fbError } = await fbQuery;
        if (fbError) throw new Error(fbError.message);

        if (!fbData || fbData.length === 0) {
          setTrends([]);
          setError("No trends found for this selection.");
          return;
        }

        const latestDate = fbData[0].fetch_date;
        rows = fbData.filter((d) => d.fetch_date === latestDate);
      }

      let mapped = rows.map(mapRow);

      if (filters.onlyNew) {
        mapped = mapped.filter((t) => t.isNew);
      }

      // Re-rank
      mapped = mapped.map((t, i) => ({ ...t, rank: i + 1 }));

      setTrends(mapped.slice(0, 50));
    } catch (err) {
      console.error("Error fetching trends:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch trends");
      setTrends([]);
    } finally {
      setIsLoading(false);
    }
  };

  return { trends, isLoading, error, analyzeTrends, categories, fetchCategories };
}
