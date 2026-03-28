import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TikTokTrend, TrendFilters } from "@/types/trends";

export function useTrends() {
  const [trends, setTrends] = useState<TikTokTrend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("analyze-trends", {
        body: {
          country: filters.country,
          period: filters.period,
          industry: filters.industry === "All Industries" ? "" : filters.industry,
        },
      });

      if (fnError) {
        throw new Error(fnError.message);
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      if (data?.trends && Array.isArray(data.trends)) {
        setTrends(data.trends);
      } else {
        throw new Error("Invalid response format");
      }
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
