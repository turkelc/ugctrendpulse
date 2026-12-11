import { describe, it, expect } from "vitest";
import { assignTrendStates } from "./trendState";
import type { PlatformTrend } from "@/types/trends";

const tiktok = (histogram: number[], isNew = false) =>
  ({ platform: "tiktok", viewCount: 100, isNew, trendingHistogram: histogram } as unknown as PlatformTrend);

const stateOf = (histogram: number[], isNew = false) =>
  assignTrendStates([tiktok(histogram, isNew)])[0].trendState;

describe("TikTok trend state from trending histogram", () => {
  // prior = average of the 4 values before the last 3, recent = average of the last 3
  it("is rising when recent / prior is at least 1.15", () => {
    expect(stateOf([100, 100, 100, 100, 115, 115, 115])).toBe("rising");
  });
  it("is saturated when recent / prior is at most 0.85", () => {
    expect(stateOf([100, 100, 100, 100, 85, 85, 85])).toBe("saturated");
  });
  it("is stable between the two thresholds", () => {
    expect(stateOf([100, 100, 100, 100, 114, 114, 114])).toBe("stable");
    expect(stateOf([100, 100, 100, 100, 86, 86, 86])).toBe("stable");
  });
  it("is rising when prior is 0 and recent is above 0", () => {
    expect(stateOf([0, 0, 0, 0, 1, 2, 3])).toBe("rising");
  });
  it("stays new when the trend is new", () => {
    expect(stateOf([100, 100, 100, 100, 50, 50, 50], true)).toBe("new");
  });
});
