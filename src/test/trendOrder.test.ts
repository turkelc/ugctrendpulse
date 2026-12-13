import { describe, expect, it } from "vitest";
import { orderTrendsForList } from "@/lib/trendOrder";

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
});
