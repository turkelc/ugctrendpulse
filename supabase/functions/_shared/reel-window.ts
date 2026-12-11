// Which date decides whether a reel belongs to a 7/14/30-day list: the day it
// was posted. The scrape time is used only when the post time is unknown.
export function reelWindowTime(row: { taken_at?: string | null; scraped_at?: string | null }): number | null {
  const t = Date.parse(row.taken_at ?? "");
  if (!Number.isNaN(t)) return t;
  const s = Date.parse(row.scraped_at ?? "");
  return Number.isNaN(s) ? null : s;
}

export function inReelWindow(
  row: { taken_at?: string | null; scraped_at?: string | null },
  days: number,
  now = Date.now(),
): boolean {
  const t = reelWindowTime(row);
  return t !== null && t >= now - days * 86400_000;
}
