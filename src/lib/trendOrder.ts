// Order of the cards on a homepage list, applied before the top-50 cut.

export interface OrderableTrend { rank: number; viewCount: number }

const validRank = (rank: number) => (rank > 0 ? rank : Number.MAX_SAFE_INTEGER);

/**
 * A TikTok-only list follows TikTok's own rank, so a hashtag TikTok ranks near
 * the top is never cut for having fewer total views than older, bigger tags.
 * Every other list (one platform or all of them) keeps the most-viewed-first order.
 */
export function orderTrendsForList<T extends OrderableTrend>(trends: T[], platformFilter: string): T[] {
  const sorted = [...trends];
  if (platformFilter === "tiktok") {
    return sorted.sort((a, b) => validRank(a.rank) - validRank(b.rank) || b.viewCount - a.viewCount);
  }
  return sorted.sort((a, b) => b.viewCount - a.viewCount || a.rank - b.rank);
}
