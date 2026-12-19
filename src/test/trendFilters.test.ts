import { describe, expect, it } from "vitest";
import { categoryQueryValues, filterClassifiedTrends, selectedStatuses } from "@/lib/trendFilters";
import { assignTrendStates } from "@/lib/trendState";
import type { PlatformTrend, TrendFilters } from "@/types/trends";

const base: TrendFilters = { platform: "tiktok", country: "United States", period: "14", industry: "All Categories" };
const makeTrend = (topic: string, category: string, state: "new" | "rising" | "saturated" | "stable", platform = "tiktok"): PlatformTrend => ({
  topic, category, platform, rank: 1, isNew: state === "new", trendState: state,
  viewCount: 100, videoCount: 1, engagementCount: 1, sourceUrl: "", rankHistory: [],
  trendingHistogram: state === "rising" ? [10, 10, 10, 10, 20, 20, 20]
    : state === "saturated" ? [20, 20, 20, 20, 10, 10, 10] : [10, 10, 10, 10, 10, 10, 10],
  relatedVideos: [], relatedCreators: [], topVideos: [],
});
const trends = assignTrendStates([
  makeTrend("newgame", "Gaming", "new"), makeTrend("newmusic", "Music", "new"),
  makeTrend("risinggame", "Gaming", "rising"), makeTrend("risingent", "Entertainment", "rising"),
  makeTrend("satmusic", "Music", "saturated"), makeTrend("satent", "Entertainment", "saturated"),
  makeTrend("stablefood", "Food & Beverage", "stable"),
]);
const topics = (filters: Partial<TrendFilters>) => filterClassifiedTrends(trends, { ...base, ...filters }).map(t => t.topic);

describe("filter groups", () => {
  it("New + Rising matches either status, including legacy onlyNew", () => {
    expect(topics({ stateFilters: ["new", "rising"], onlyNew: true })).toEqual(["newgame", "newmusic", "risinggame", "risingent"]);
  });
  it("New + Saturated matches either status", () => {
    expect(topics({ stateFilters: ["new", "saturated"] })).toEqual(["newgame", "newmusic", "satmusic", "satent"]);
  });
  it("two categories match either category", () => {
    expect(topics({ categoryFilters: ["Gaming", "Music"] })).toEqual(["newgame", "newmusic", "risinggame", "satmusic"]);
  });
  it("New + one category requires both groups to match", () => {
    expect(topics({ stateFilters: ["new"], categoryFilters: ["Gaming"] })).toEqual(["newgame"]);
  });
  it("New alone matches only New; empty groups allow everything", () => {
    expect(topics({ stateFilters: ["new"] })).toEqual(["newgame", "newmusic"]);
    expect(topics({ stateFilters: [], categoryFilters: [] })).toHaveLength(7);
    expect(selectedStatuses({ onlyNew: true })).toEqual(["new"]);
  });
  it("platform remains an AND group", () => {
    const mixed = [...trends, makeTrend("ytnew", "Gaming", "new", "youtube")];
    expect(filterClassifiedTrends(mixed, { ...base, stateFilters: ["new"], categoryFilters: ["Gaming"] }).map(t => t.topic)).toEqual(["newgame"]);
    expect(filterClassifiedTrends(mixed, { ...base, platform: "all", stateFilters: ["new"], categoryFilters: ["Gaming"] }).map(t => t.topic)).toEqual(["newgame", "ytnew"]);
  });
  it("limits matches only after filtering, so candidates beyond 50 can match", () => {
    const candidates = [...Array.from({ length: 55 }, (_, i) => makeTrend(`stable${i}`, "Gaming", "stable")), ...trends];
    expect(filterClassifiedTrends(candidates, { ...base, stateFilters: ["new"] }).map(t => t.topic)).toEqual(["newgame", "newmusic"]);
    expect(filterClassifiedTrends(candidates, base)).toHaveLength(50);
  });
  it("preserves merged category alternatives", () => {
    expect(categoryQueryValues(["Travel & Events", "Music"])).toEqual(["Travel & Events", "Travel", "Music"]);
  });
});