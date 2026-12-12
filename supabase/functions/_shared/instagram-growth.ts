// Growth rule for Instagram topics: a hashtag stays on a list only when it shows
// up clearly more often now than it did in the baseline month.
// The baseline counts reels over 30 days, so it is scaled down to the length of
// the list's window before comparing; otherwise a 7-day list is measured against
// a month of reels and almost every hashtag looks like it is shrinking.
export const BASELINE_DAYS = 30;
export const MIN_GROWTH = 1.5;

export function growthRatio(reelCount: number, baselineCount: number, periodDays: number): number {
  const expected = baselineCount * (periodDays / BASELINE_DAYS);
  return reelCount / (expected + 1);
}

export function passesGrowth(reelCount: number, baselineCount: number, periodDays: number): boolean {
  return growthRatio(reelCount, baselineCount, periodDays) >= MIN_GROWTH;
}
