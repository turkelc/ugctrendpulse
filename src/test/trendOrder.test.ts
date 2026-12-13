import { describe, expect, it } from "vitest";
import { orderTrendsForList } from "@/lib/trendOrder";
import { isHiddenTopic } from "@/lib/hiddenTopics";

// 60 big, low-ranked tags plus one tag TikTok ranks #5 with fewer views.
const bigTags = Array.from({ length: 60 }, (_, i) => ({ topic: `big${i}`, rank: i + 6, viewCount: 100_000_000 - i }));
const risingTag = { topic: "punchthemonkey", rank: 5, viewCount: 25_887_241 };

describe("homepage list order", () => {
  it("keeps a tag TikTok ranks #5 inside the top 50 of a TikTok list, whatever its views", () => {
    const top50 = orderTrendsForList([...bigTags, risingTag], "tiktok").slice(0, 50);
    expect(top50[0].topic).toBe("punchthemonkey");
  });

  it("puts tags without a rank after the ranked ones on a TikTok list", () => {
    const ordered = orderTrendsForList([{ topic: "norank", rank: 0, viewCount: 9e9 }, risingTag], "tiktok");
    expect(ordered.map((t) => t.topic)).toEqual(["punchthemonkey", "norank"]);
  });

  it("keeps the most-viewed-first order on the other lists", () => {
    for (const filter of ["all", "youtube", "instagram"]) {
      const ordered = orderTrendsForList([risingTag, ...bigTags], filter);
      expect(ordered[0].topic).toBe("big0");
      expect(ordered[ordered.length - 1].topic).toBe("punchthemonkey");
    }
  });

  it("keeps a most-viewed tag in a TikTok list even when TikTok ranks it 89th", () => {
    const small = Array.from({ length: 88 }, (_, i) => ({ topic: `small${i}`, rank: i + 1, viewCount: 1_000_000 - i }));
    const bigTag = { topic: "lunchinmycity", rank: 89, viewCount: 704_419_612 };
    const top50 = orderTrendsForList([...small, bigTag], "tiktok").slice(0, 50).map((t) => t.topic);
    expect(top50.slice(0, 2)).toEqual(["small0", "lunchinmycity"]);
  });
});

describe("hidden topics", () => {
  it("hides the four TikTok tags the owner removed, in any spelling", () => {
    for (const topic of ["justgolive", "shopwithconfidence", "highhopes", "sidehustlelive", "#JustGoLIVE "]) {
      expect(isHiddenTopic("tiktok", topic)).toBe(true);
    }
  });

  it("keeps other tags, and the same words on other platforms", () => {
    expect(isHiddenTopic("tiktok", "punchthemonkey")).toBe(false);
    expect(isHiddenTopic("tiktok", "golivegrowfast")).toBe(false);
    expect(isHiddenTopic("youtube", "highhopes")).toBe(false);
  });
});
