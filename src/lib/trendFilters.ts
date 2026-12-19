import type { PlatformTrend, TrendFilters, TrendState } from "@/types/trends";

export function selectedCategories(filters: Pick<TrendFilters, "industry" | "categoryFilters">): string[] {
  const choices = filters.categoryFilters ?? [filters.industry];
  return [...new Set(choices.filter((c) => c && c !== "All Categories" && c !== "All Industries"))];
}

export function categoryQueryValues(categories: string[]): string[] {
  return [...new Set(categories.flatMap((c) => c === "Travel & Events" ? [c, "Travel"] : [c]))];
}

export function selectedStatuses(filters: Pick<TrendFilters, "onlyNew" | "stateFilters">): TrendState[] {
  // Legacy onlyNew is a selection in the status group, never a separate AND gate.
  return [...new Set([...(filters.stateFilters || []), ...(filters.onlyNew ? ["new" as const] : [])])];
}

export function filterClassifiedTrends(trends: PlatformTrend[], filters: TrendFilters, limit = 50): PlatformTrend[] {
  const categories = categoryQueryValues(selectedCategories(filters));
  const statuses = selectedStatuses(filters);
  return trends.filter((trend) =>
    (filters.platform === "all" || trend.platform === filters.platform) &&
    (categories.length === 0 || categories.includes(trend.category)) &&
    (statuses.length === 0 || (trend.trendState !== undefined && statuses.includes(trend.trendState)))
  ).slice(0, limit);
}