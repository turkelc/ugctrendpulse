import { describe, expect, it } from "vitest";
import { cleanVideoPlatformUrl } from "@/lib/outboundVideoLinks";

describe("clean outbound video and creator destinations", () => {
  it("keeps TikTok username and video ID while removing tracking and fragment", () => {
    expect(cleanVideoPlatformUrl("http://m.tiktok.com/@user.name_1/video/1234567890?is_from_webapp=1&sender_device=pc#share"))
      .toBe("https://www.tiktok.com/@user.name_1/video/1234567890");
  });
  it("cleans creator URLs on all three platforms", () => {
    expect(cleanVideoPlatformUrl("https://www.tiktok.com/@user.name_1/?lang=en" )).toBe("https://www.tiktok.com/@user.name_1");
    expect(cleanVideoPlatformUrl("http://instagram.com/user.name/?igsh=abc#bio")).toBe("https://www.instagram.com/user.name/");
    expect(cleanVideoPlatformUrl("http://m.youtube.com/@creator?si=abc")).toBe("https://www.youtube.com/@creator");
  });
  it("normalizes Instagram reels and removes tracking", () => {
    expect(cleanVideoPlatformUrl("https://instagram.com/reels/AbCd/?igsh=abc")).toBe("https://www.instagram.com/reel/AbCd/");
  });
  it("retains only YouTube's required video identifier", () => {
    expect(cleanVideoPlatformUrl("https://youtu.be/AbCd123?si=abc&t=10")).toBe("https://www.youtube.com/watch?v=AbCd123");
    expect(cleanVideoPlatformUrl("https://youtube.com/watch?v=AbCd123&feature=share&t=10#x")).toBe("https://www.youtube.com/watch?v=AbCd123");
    expect(cleanVideoPlatformUrl("https://youtube.com/shorts/AbCd123?si=abc")).toBe("https://www.youtube.com/shorts/AbCd123");
  });
  it("keeps search destinations functional without tracking", () => {
    expect(cleanVideoPlatformUrl("https://youtube.com/results?search_query=fun%20cats&si=abc")).toBe("https://www.youtube.com/results?search_query=fun%20cats");
  });
  it("does not emit unsafe, foreign, or missing URLs", () => {
    for (const value of ["javascript:alert(1)", "https://tiktok.com.evil.test/@user", "not a url", "https://youtube.com/watch?si=abc", "", undefined]) {
      expect(cleanVideoPlatformUrl(value)).toBeUndefined();
    }
  });
});
