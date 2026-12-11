import { inReelWindow } from "../../supabase/functions/_shared/reel-window";

const now = Date.parse("2026-12-11T12:00:00Z");
const daysAgo = (d: number) => new Date(now - d * 86400_000).toISOString();

describe("Instagram list window", () => {
  it("uses the reel's post time, not the scrape time", () => {
    // scraped today but posted 40 days ago: outside every list
    expect(inReelWindow({ taken_at: daysAgo(40), scraped_at: daysAgo(0) }, 30, now)).toBe(false);
    // posted 5 days ago: in the 7-day list whenever it was scraped
    expect(inReelWindow({ taken_at: daysAgo(5), scraped_at: daysAgo(0) }, 7, now)).toBe(true);
    expect(inReelWindow({ taken_at: daysAgo(10), scraped_at: daysAgo(0) }, 7, now)).toBe(false);
    expect(inReelWindow({ taken_at: daysAgo(10), scraped_at: daysAgo(0) }, 14, now)).toBe(true);
  });

  it("falls back to the scrape time only when the post time is missing", () => {
    expect(inReelWindow({ taken_at: null, scraped_at: daysAgo(3) }, 7, now)).toBe(true);
    expect(inReelWindow({ taken_at: null, scraped_at: daysAgo(9) }, 7, now)).toBe(false);
  });
});
