import type { PlatformTrend, TrendState } from "@/types/trends";

/**
 * Calculate trend state for a list of trends.
 * Uses rank history (last 3 fetch dates) and view percentiles.
 */
export function assignTrendStates(trends: PlatformTrend[]): PlatformTrend[] {
  if (trends.length === 0) return trends;

  // Calculate view percentiles
  const views = trends.map((t) => t.viewCount).sort((a, b) => a - b);
  const p25 = views[Math.floor(views.length * 0.25)] ?? 0;
  const p90 = views[Math.floor(views.length * 0.9)] ?? Infinity;

  return trends.map((trend) => {
    const state = computeState(trend, p25, p90);
    return { ...trend, trendState: state };
  });
}

function computeState(trend: PlatformTrend, p25View: number, p90View: number): TrendState {
  // New: never seen before
  if (trend.isNew) return "new";

  // TikTok: rank snapshots are static day-to-day, so derive state from the
  // trending histogram (interest over time) instead of rank history.
  if (trend.platform === "tiktok") {
    const values = trend.trendingHistogram || [];
    if (values.length < 7) return "stable";

    const recentVals = values.slice(-3);
    const priorVals = values.slice(-7, -3);
    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const recent = avg(recentVals);
    const prior = avg(priorVals);

    if (prior === 0) {
      return recent > 0 ? "rising" : "stable";
    }
    const ratio = recent / prior;
    if (ratio >= 1.15) return "rising";
    if (ratio <= 0.85) return "saturated";
    return "stable";
  }

  const history = trend.rankHistory;
  if (!history || history.length < 2) {
    // Not enough history, default to stable
    return "stable";
  }

  // Use last 3 points (or fewer)
  const recent = history.slice(-3);
  const rankDelta = recent[recent.length - 1].rank - recent[0].rank;
  // Negative delta = improving (rank going down = better)

  // Early: low views but rank improving fast
  if (trend.viewCount <= p25View && rankDelta < -2) {
    return "early";
  }

  // Saturated: high views but rank declining
  if (trend.viewCount >= p90View && rankDelta > 0) {
    return "saturated";
  }

  // Rising: rank improving
  if (rankDelta < -1) {
    return "rising";
  }

  // Stable: rank within ±2
  if (Math.abs(rankDelta) <= 2) {
    return "stable";
  }

  // Falling rank but not saturated → stable
  return "stable";
}
