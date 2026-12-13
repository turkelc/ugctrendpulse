import { describe, expect, it } from "vitest";
import {
  decideInsight,
  extractSourceUrls,
  mayOverwriteInsight,
  needsInsight,
  parseInsightJson,
} from "../../supabase/functions/_shared/insight-decision";

const explained = (confidence: string) =>
  parseInsightJson(JSON.stringify({ status: "explained", trigger: "Album release on Dec 11", reason_en: "A new album came out.", confidence }));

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

  it("does not save an answer that names no specific trigger", () => {
    const generic = (trigger?: string) =>
      parseInsightJson(JSON.stringify({ status: "explained", trigger, reason_en: "Users share content about the city.", confidence: "high" }));
    expect(decideInsight(generic(""), ["q"])).toBe("unknown");
    expect(decideInsight(generic("   "), ["q"])).toBe("unknown");
    expect(decideInsight(generic(undefined), ["q"])).toBe("unknown");
  });

  it("does not save an answer made without a web search", () => {
    expect(decideInsight(explained("high"), [])).toBe("no_search");
    expect(decideInsight(explained("high"), undefined)).toBe("no_search");
    expect(decideInsight(explained("high"), [""])).toBe("no_search");
    expect(decideInsight(null, [])).toBe("no_search"); // no search: the format step is never asked
  });

  it("treats text that is not the expected JSON as a parse failure", () => {
    expect(parseInsightJson("I think it is trending because")).toBeNull();
    expect(parseInsightJson('{"status":"maybe","reason_en":"x","confidence":"high"}')).toBeNull();
    expect(decideInsight(null, ["q"])).toBe("parse_fail");
  });
});

describe("which existing texts the write step may replace", () => {
  it("keeps texts dated within the last 14 days and replaces older ones", () => {
    const row = (date: string, reason_en: string | null = "A text") => ({ date, reason_en });
    expect(mayOverwriteInsight(row("2026-12-13"), "2026-12-13")).toBe(false);
    expect(mayOverwriteInsight(row("2026-11-29"), "2026-12-13")).toBe(false); // exactly 14 days old
    expect(mayOverwriteInsight(row("2026-11-28"), "2026-12-13")).toBe(true); // 15 days old
    expect(mayOverwriteInsight(row("2026-12-13", null), "2026-12-13")).toBe(true); // row with no text
    expect(mayOverwriteInsight(row("2026-12-13", "  "), "2026-12-13")).toBe(true);
  });
});

describe("which source links are stored", () => {
  it("keeps unique web links from the search step in order", () => {
    const chunks = [
      { web: { uri: "https://a.example/1", title: "a" } },
      { web: { uri: "https://b.example/2" } },
      { web: { uri: "https://a.example/1" } },
      { web: { uri: "javascript:alert(1)" } },
      { retrievedContext: {} },
    ];
    expect(extractSourceUrls(chunks)).toEqual(["https://a.example/1", "https://b.example/2"]);
    expect(extractSourceUrls(undefined)).toEqual([]);
  });
});
