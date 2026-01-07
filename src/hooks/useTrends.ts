import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Trend, TrendFilters } from "@/types/trends";

export function useTrends() {
  const [trends, setTrends] = useState<Trend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("analyze-trends", {
        body: {
          industry: filters.industry === "All Industries" ? "" : filters.industry,
          location: filters.location === "Global" ? "" : filters.location,
          ageGroup: filters.ageGroup === "All Ages" ? "" : filters.ageGroup,
          platforms: filters.platforms.length > 0 ? filters.platforms : undefined,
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
      setError(err instanceof Error ? err.message : "Failed to analyze trends");
      setTrends([]);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    trends,
    isLoading,
    error,
    analyzeTrends,
  };
}