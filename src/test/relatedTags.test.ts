import { describe, expect, it } from "vitest";
import {
  computeRelatedTags,
  extractHashtags,
  isGenericTag,
  normalizePhraseTag,
} from "../../supabase/functions/_shared/related-tags";

const video = (id: string, caption: string) => ({ id, tags: extractHashtags(caption) });

describe("related hashtags of a topic", () => {
  it("keeps only tags found in at least 2 different videos", () => {
    const tags = computeRelatedTags("avengersdoomsday", [
      video("1", "#avengersdoomsday #marvel #trailer"),
      video("2", "#avengersdoomsday #marvel #cinemacon2026"),
      video("3", "#avengersdoomsday #trailer #marvel"),
    ]);
    expect(tags).toEqual(["marvel", "trailer"]); // marvel in 3 videos, trailer in 2, cinemacon2026 in 1
  });

  it("does not count the same video twice", () => {
    const v = video("1", "#gta6 #rockstar");
    expect(computeRelatedTags("gta6", [v, { ...v }])).toEqual([]);
    expect(computeRelatedTags("gta6", [video("1", "#rockstar #rockstar"), video("2", "#gta6")])).toEqual([]);
  });

  it("drops the topic itself, however it is written", () => {
    const tags = computeRelatedTags("gta 6", [video("1", "#GTA6 #gta_6 #rockstar"), video("2", "#gta6 #rockstar")]);
    expect(tags).toEqual(["rockstar"]);
  });

  it("drops generic tags, Turkish ones included", () => {
    const generic = ["fyp", "foryou", "foryoupage", "viral", "trending", "explore", "reels", "shorts", "tiktok", "capcut", "keşfet", "keşfetteyiz", "fypシ"];
    for (const g of generic) expect(isGenericTag(g), g).toBe(true);
    const caption = `#dizi ${generic.map((g) => `#${g}`).join(" ")}`;
    expect(computeRelatedTags("kızılcıkşerbeti", [video("1", caption), video("2", caption)])).toEqual(["dizi"]);
  });

  it("returns the top 8 by number of videos", () => {
    const names = ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8", "i9", "j10"];
    // tag i appears in (12 - i) videos, so a1 is the most frequent
    const videos = Array.from({ length: 12 }, (_, n) =>
      video(String(n), names.filter((_, i) => n < 12 - i).map((t) => `#${t}`).join(" ")));
    expect(computeRelatedTags("topic", videos)).toEqual(names.slice(0, 8));
  });

  it("keeps a YouTube tag only when it is a short phrase", () => {
    expect(normalizePhraseTag("Avengers Doomsday")).toBe("avengers doomsday");
    expect(normalizePhraseTag("how to watch the new trailer online")).toBeNull();
  });
});
