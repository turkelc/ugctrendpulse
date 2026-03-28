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

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const countryCode = COUNTRY_MAP[filters.country] || "US";
      const period = parseInt(filters.period, 10);

      let query = supabase
        .from("tiktok_trends")
        .select("*")
        .eq("country_code", countryCode)
        .eq("period", period)
        .order("fetch_date", { ascending: false })
        .order("rank", { ascending: true })
        .limit(50);

      if (filters.industry && filters.industry !== "All Industries") {
        query = query.eq("industry_name", filters.industry);
      }

      const { data, error: dbError } = await query;

      if (dbError) throw new Error(dbError.message);

      if (!data || data.length === 0) {
        setTrends([]);
        setError("No trends found for this selection. Try running a fetch first.");
        return;
      }

      // Only show the most recent fetch_date
      const latestDate = data[0].fetch_date;
      const latestData = data.filter((d) => d.fetch_date === latestDate);

      setTrends(
        latestData.map((row) => ({
          rank: row.rank ?? 0,
          hashtag: row.hashtag,
          industryName: row.industry_name ?? "General",
          videoCount: row.video_count ?? 0,
          viewCount: Number(row.view_count ?? 0),
          isNew: row.is_new ?? false,
          trendLink: row.tiktok_url ?? "",
        }))
      );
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
