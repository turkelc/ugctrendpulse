import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TikTokTrend, TrendFilters } from "@/types/trends";

const COUNTRY_MAP: Record<string, string> = {
  "United States": "US",
  "Turkey": "TR",
  "Israel": "IL",
  "United Kingdom": "GB",
  "Germany": "DE",
};

export function useTrends() {
  const [trends, setTrends] = useState<TikTokTrend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizeTrendingHistogram = (histogram: unknown): number[] => {
    if (!Array.isArray(histogram)) return [];

    return histogram
      .map((item) => {
        if (typeof item === "number") return item;
        if (
          item &&
          typeof item === "object" &&
          "value" in item &&
          typeof (item as { value: unknown }).value === "number"
        ) {
          return (item as { value: number }).value;
        }
        return null;
      })
      .filter((value): value is number => value !== null);
  };

  const getBatchKey = (fetchedAt: string | null | undefined) => {
    if (!fetchedAt) return "";
    return new Date(fetchedAt).toISOString().slice(0, 16);
  };

  const mapRows = (rows: any[]) => {
    const sortedByFetchTime = [...rows].sort(
      (a, b) => new Date(b.fetched_at ?? 0).getTime() - new Date(a.fetched_at ?? 0).getTime()
    );

    const latestBatchKey = getBatchKey(sortedByFetchTime[0]?.fetched_at);
    const latestBatchRows = latestBatchKey
      ? sortedByFetchTime.filter((row) => getBatchKey(row.fetched_at) === latestBatchKey)
      : sortedByFetchTime;

    const uniqueRows = new Map<string, any>();
    const sortedRows = latestBatchRows.sort((a, b) => {
      const rankDiff = (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER);
      if (rankDiff !== 0) return rankDiff;

      return new Date(b.fetched_at ?? 0).getTime() - new Date(a.fetched_at ?? 0).getTime();
    });

    for (const row of sortedRows) {
      const key = row.rank != null ? `rank:${row.rank}` : `id:${row.id}`;
      if (!uniqueRows.has(key)) {
        uniqueRows.set(key, row);
      }
    }

    return Array.from(uniqueRows.values())
      .slice(0, 50)
      .map((row) => ({
        rank: row.rank ?? 0,
        hashtag: row.hashtag,
        industryName: row.industry_name ?? "General",
        videoCount: row.video_count ?? 0,
        viewCount: Number(row.view_count ?? 0),
        isNew: row.is_new ?? false,
        trendLink: row.tiktok_url ?? "",
        trendingHistogram: normalizeTrendingHistogram(row.trending_histogram),
        relatedCreators: Array.isArray(row.related_creators)
          ? (row.related_creators as any[]).map((c) => ({
              avatar: c.avatar ?? "",
              nickName: c.nickName ?? "",
              profileUrl: c.profileUrl ?? "",
            }))
          : [],
        topVideos: Array.isArray(row.top_videos)
          ? (row.top_videos as any[]).map((v) => ({
              id: v.id ?? "",
              url: v.url ?? "",
              desc: v.desc ?? "",
              cover: v.cover ?? "",
              author: v.author ?? "",
              plays: v.plays ?? 0,
              likes: v.likes ?? 0,
            }))
          : [],
      }));
  };

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const countryCode = COUNTRY_MAP[filters.country] || "US";
      const period = parseInt(filters.period, 10);

      const today = new Date().toISOString().split("T")[0];

      let query = supabase
        .from("tiktok_trends")
        .select("*")
        .eq("country_code", countryCode)
        .eq("period", period)
        .eq("fetch_date", today)
        .order("fetched_at", { ascending: false })
        .order("rank", { ascending: true })
        .limit(200);

      if (filters.industry && filters.industry !== "All Industries") {
        query = query.eq("industry_name", filters.industry);
      }

      const { data, error: dbError } = await query;

      if (dbError) throw new Error(dbError.message);

      if (!data || data.length === 0) {
        let fallbackQuery = supabase
          .from("tiktok_trends")
          .select("*")
          .eq("country_code", countryCode)
          .eq("period", period)
          .order("fetch_date", { ascending: false })
          .order("fetched_at", { ascending: false })
          .order("rank", { ascending: true })
          .limit(200);

        if (filters.industry && filters.industry !== "All Industries") {
          fallbackQuery = fallbackQuery.eq("industry_name", filters.industry);
        }

        const { data: fallbackData, error: fbError } = await fallbackQuery;

        if (fbError) throw new Error(fbError.message);

        if (!fallbackData || fallbackData.length === 0) {
          setTrends([]);
          setError("No trends found for this selection. Try running a fetch first.");
          return;
        }

        const latestDate = fallbackData[0].fetch_date;
        const latestData = fallbackData.filter((d) => d.fetch_date === latestDate);

        setTrends(mapRows(latestData));
        return;
      }

      setTrends(mapRows(data));
    } catch (err) {
      console.error("Error fetching trends:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch trends");
      setTrends([]);
    } finally {
      setIsLoading(false);
    }
  };

  return { trends, isLoading, error, analyzeTrends };
}
