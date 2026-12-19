import { describe, expect, it } from "vitest";
import { cleanTopicName, mergeTopicRows } from "../../supabase/functions/_shared/topic-name";
import { normalizeHashtag } from "../../supabase/functions/_shared/related-tags";

describe("stored topic names", () => {
  it("strips punctuation and brackets from both ends", () => {
    expect(cleanTopicName("türkdizisi]")).toBe("türkdizisi");
    expect(cleanTopicName("[türkdizisi]")).toBe("türkdizisi");
    expect(cleanTopicName("#ohyeah?")).toBe("ohyeah");
    expect(cleanTopicName(" (gta6)… ")).toBe("gta6");
    expect(cleanTopicName("ateez_official_")).toBe("ateez_official");
    expect(cleanTopicName("??")).toBe("");
  });

  it("strips emoji from both ends", () => {
    expect(cleanTopicName("galatasaray💛❤")).toBe("galatasaray");
    expect(cleanTopicName("amedspor💚❤️")).toBe("amedspor");
    expect(cleanTopicName("filistin🇰🇼")).toBe("filistin");
    expect(cleanTopicName("pridemonth🏳️‍🌈")).toBe("pridemonth");
    expect(cleanTopicName("💛❤️")).toBe("");
  });

  it("leaves the inside of the name and letters with accents alone", () => {
    expect(cleanTopicName("passion__for__craft__")).toBe("passion__for__craft");
    expect(cleanTopicName("gta 6")).toBe("gta 6");
    expect(cleanTopicName("เทรนด์วันนี้")).toBe("เทรนด์วันนี้");
    expect(cleanTopicName("fypシ゚")).toBe("fypシ゚");
    expect(cleanTopicName("سوريا🇸🇾")).toBe("سوريا");
  });

  it("cleans hashtags read from captions the same way", () => {
    expect(normalizeHashtag("#follow_pls_")).toBe("follow_pls");
  });

  it("merges rows that become the same topic, keeping the best rank and the larger counts", () => {
    const rows = mergeTopicRows(
      [
        { hashtag: "ysisi?", country_code: "US", rank: 4, view_count: 10, video_count: 9 },
        { hashtag: "ysisi", country_code: "US", rank: 7, view_count: 50, video_count: 2 },
        { hashtag: "ysisi", country_code: "TR", rank: 1, view_count: 1, video_count: 1 },
        { hashtag: "??", country_code: "US", rank: 2, view_count: 5, video_count: 5 },
      ],
      "hashtag",
      (r) => `${r.hashtag}|${r.country_code}`,
    );
    expect(rows).toEqual([
      { hashtag: "ysisi", country_code: "US", rank: 4, view_count: 50, video_count: 9 },
      { hashtag: "ysisi", country_code: "TR", rank: 1, view_count: 1, video_count: 1 },
    ]);
  });
});
