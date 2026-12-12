import { describe, expect, it } from "vitest";
import { growthRatio, passesGrowth } from "../../supabase/functions/_shared/instagram-growth";

describe("Instagram growth rule", () => {
  it("compares a 7-day list with a week's share of the baseline month", () => {
    // 9 reels this week against 17 in the baseline month (about 4 a week).
    expect(passesGrowth(9, 17, 7)).toBe(true);
    // 3 reels this week against 108 in the baseline month (about 25 a week).
    expect(passesGrowth(3, 108, 7)).toBe(false);
  });

  it("leaves the 30-day list measured against the whole baseline month", () => {
    expect(growthRatio(10, 4, 30)).toBe(2);
    expect(passesGrowth(7, 4, 30)).toBe(false);
    expect(passesGrowth(8, 4, 30)).toBe(true);
  });

  it("keeps a hashtag with no baseline only from 2 reels up", () => {
    expect(passesGrowth(1, 0, 7)).toBe(false);
    expect(passesGrowth(2, 0, 7)).toBe(true);
  });
});
