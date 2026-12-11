import { TrendCard } from "./TrendCard";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import type { PlatformTrend } from "@/types/trends";

interface TrendGridProps {
  trends: PlatformTrend[];
  isLoading: boolean;
  error: string | null;
  hasSearched: boolean;
  country?: string;
  period?: string;
  lastUpdated?: string | null;
}

function TrendCardSkeleton() {
  return (
    <div className="rounded-lg border border-border/50 bg-card p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-5 w-32" />
        </div>
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
      <Skeleton className="h-6 w-20 rounded-full" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-16 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function TrendGrid({ trends, isLoading, error, hasSearched, country = "US", period = "7", lastUpdated }: TrendGridProps) {
  const { t, locale } = useI18n();
  const lastUpdatedLabel = lastUpdated
    ? new Date(`${lastUpdated}T00:00:00Z`).toLocaleDateString(locale === "tr" ? "tr-TR" : "en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <TrendCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-destructive/10 p-4 mb-4">
          <AlertCircle className="h-8 w-8 text-destructive" />
        </div>
        <h3 className="text-lg font-semibold mb-2">{t("grid.error")}</h3>
        <p className="text-muted-foreground max-w-md">{error}</p>
      </div>
    );
  }

  if (!hasSearched) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full gradient-primary p-4 mb-4 shadow-glow">
          <Sparkles className="h-8 w-8 text-primary-foreground" />
        </div>
        <h3 className="text-xl font-display font-semibold mb-2">{t("grid.discover")}</h3>
        <p className="text-muted-foreground max-w-md">{t("grid.discoverDesc")}</p>
      </div>
    );
  }

  if (trends.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="rounded-full bg-muted p-4 mb-4">
          <Sparkles className="h-8 w-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold mb-2">{t("grid.noTrends")}</h3>
        <p className="text-muted-foreground max-w-md">{t("grid.noTrendsDesc")}</p>
      </div>
    );
  }

  return (
    <>
    {lastUpdatedLabel && (
      <p className="mb-2 text-right text-xs text-muted-foreground" data-testid="last-updated">
        {locale === "tr" ? "Son güncelleme" : "Last updated"}: {lastUpdatedLabel}
      </p>
    )}
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 min-w-0 items-stretch" data-trend-grid>
      {trends.map((trend, i) => (
        <div key={`${trend.platform}-${trend.topic}-${trend.rank}`} data-trend-index={i} className="h-full">
          <TrendCard trend={trend} country={country} period={period} />
        </div>
      ))}
    </div>
    </>
  );
}
