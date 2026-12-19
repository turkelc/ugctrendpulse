import { describe, expect, it } from "vitest";
import {
  ALLOWED_CATEGORIES,
  buildCategoryPrompt,
  CATEGORY_BATCH_SIZE,
  chunk,
  needsAiCategory,
  parseCategoryResponse,
  selectTopicsForClassification,
} from "../../supabase/functions/_shared/category-classifier";

describe("category classifier", () => {
  it("replaces only default categories", () => {
    expect(needsAiCategory("Entertainment")).toBe(true);
    expect(needsAiCategory("General")).toBe(true);
    expect(needsAiCategory(null)).toBe(true);
    expect(needsAiCategory("Sports")).toBe(false);
  });

  it("asks for 50 topics per request", () => {
    const topics = Array.from({ length: 120 }, (_, i) => `t${i}`);
    expect(CATEGORY_BATCH_SIZE).toBe(50);
    expect(chunk(topics, CATEGORY_BATCH_SIZE).map((b) => b.length)).toEqual([50, 50, 20]);
  });

  it("keeps the allowed list and the news rule in the prompt", () => {
    const prompt = buildCategoryPrompt(["nba", "punchthemonkey"]);
    for (const c of ALLOWED_CATEGORIES) expect(prompt).toContain(c);
    expect(prompt).toContain("always return 'News & Politics'");
    expect(prompt).toContain("1. #nba");
    expect(prompt).toContain("2. #punchthemonkey");
  });

  it("maps answers back to topics and drops anything outside the allowed list", () => {
    const topics = ["NBA", "punchthemonkey", "gta6", "lobstersalad"];
    const answer = JSON.stringify([
      { i: 1, category: "Sports" },
      { i: 2, category: "news & politics" },
      { i: 3, category: "Video Games" },
      { i: 9, category: "Music" },
    ]);
    const result = parseCategoryResponse(answer, topics);
    expect([...result.entries()]).toEqual([["nba", "Sports"], ["punchthemonkey", "News & Politics"]]);
  });

  it("does not send TR-only topics for new classification", () => {
    const usTopics = new Set(["nba", "wrapped"]);
    expect(selectTopicsForClassification(["NBA", "galatasaray", " wrapped "], usTopics)).toEqual(["NBA", " wrapped "]);
  });

  it("returns nothing for an unreadable answer", () => {
    expect(parseCategoryResponse("sorry", ["nba"]).size).toBe(0);
    expect(parseCategoryResponse(null, ["nba"]).size).toBe(0);
  });
});
