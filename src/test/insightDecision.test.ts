import { describe, expect, it } from "vitest";
import {
  decideInsight,
  needsInsight,
  parseInsightJson,
} from "../../supabase/functions/_shared/insight-decision";

const explained = (confidence: string) =>
  parseInsightJson(JSON.stringify({ status: "explained", reason_en: "A new album came out.", confidence }));

describe("which topics get a new reason", () => {
  it("picks topics with no text and texts older than 14 days", () => {
    expect(needsInsight(null, "2026-12-13")).toBe(true);
    expect(needsInsight("2026-11-28", "2026-12-13")).toBe(true); // 15 days old
    expect(needsInsight("2026-11-29", "2026-12-13")).toBe(false); // exactly 14 days old
    expect(needsInsight("2026-12-13", "2026-12-13")).toBe(false);
  });
});

describe("which generated reasons are saved", () => {
  it("saves an explained answer with high or medium confidence that used web search", () => {
    expect(decideInsight(explained("high"), ["why is x trending"])).toBe("written");
    expect(decideInsight(explained("medium"), ["why is x trending"])).toBe("written");
  });

  it("does not save a low-confidence or unknown answer", () => {
    expect(decideInsight(explained("low"), ["q"])).toBe("unknown");
    const unknown = parseInsightJson('{"status":"unknown","reason_en":"","confidence":"low"}');
    expect(decideInsight(unknown, ["q"])).toBe("unknown");
  });

  it("does not save an answer made without a web search", () => {
    expect(decideInsight(explained("high"), [])).toBe("no_search");
    expect(decideInsight(explained("high"), undefined)).toBe("no_search");
  });

  it("treats text that is not the expected JSON as a parse failure", () => {
    expect(parseInsightJson("I think it is trending because")).toBeNull();
    expect(parseInsightJson('{"status":"maybe","reason_en":"x","confidence":"high"}')).toBeNull();
    expect(decideInsight(null, ["q"])).toBe("parse_fail");
  });
});
