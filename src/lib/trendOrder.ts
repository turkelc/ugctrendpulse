// Order of the cards on a homepage list, applied before the top-50 cut.

export interface OrderableTrend { rank: number; viewCount: number }

const validRank = (rank: number) => (rank > 0 ? rank : Number.MAX_SAFE_INTEGER);

/**
 * A TikTok-only list alternates between TikTok's own rank and the most-viewed
 * tags (rank first), so the cut keeps both a new tag TikTok ranks near the top
 * and a big tag whose TikTok rank has slipped.
 * Every other list (one platform or all of them) keeps the most-viewed-first order.
 */
export function orderTrendsForList<T extends OrderableTrend>(trends: T[], platformFilter: string): T[] {
  const byViews = [...trends].sort((a, b) => b.viewCount - a.viewCount || a.rank - b.rank);
  if (platformFilter !== "tiktok") return byViews;

  const byRank = [...trends].sort((a, b) => validRank(a.rank) - validRank(b.rank) || b.viewCount - a.viewCount);
  const seen = new Set<T>();
  const mixed: T[] = [];
  for (let i = 0; i < trends.length; i++) {
    for (const trend of [byRank[i], byViews[i]]) {
      if (!seen.has(trend)) {
        seen.add(trend);
        mixed.push(trend);
      }
    }
  }
  return mixed;
}
