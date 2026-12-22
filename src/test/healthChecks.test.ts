import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACTOR_ITEM_CAPS, checkApifyCapHits, checkDefaultCategoryShare, checkInsightsWritten,
  checkInsightUnknownRate, checkListFreshness, evaluateHealth,
} from "../../supabase/functions/_shared/health-checks";

const today = "2026-12-22";
const list = (count: number, previousDays: number[]) =>
  checkListFreshness({ platform: "tiktok", country_code: "US", period: 7, today: count, previousDays });

describe("list freshness", () => {
  it("fails at 0, warns below half of the average, passes at half", () => {
    const week = Array(7).fill(100);
    expect(list(0, week).status).toBe("fail");
    expect(list(49, week).status).toBe("warn");
    expect(list(50, week)).toMatchObject({ status: "ok", value: 50, threshold: 50, details: { period: 7, average_7d: 100 } });
  });

  it("does not let days without rows lower the bar", () => {
    expect(list(40, [100, 0, 0, 0, 0, 0, 100])).toMatchObject({ status: "warn", details: { days_with_rows: 2 } });
  });

  it("without history only fails at 0", () => {
    expect(list(5, Array(7).fill(0))).toMatchObject({ status: "ok", threshold: null });
    expect(list(0, []).status).toBe("fail");
  });
});

describe("insight checks", () => {
  it("fails when nothing was written", () => {
    expect(checkInsightsWritten(0).status).toBe("fail");
    expect(checkInsightsWritten(1).status).toBe("ok");
  });

  it("warns above 40% and fails above 70% without a reason", () => {
    const status = (withoutReason: number) => checkInsightUnknownRate({ total: 100, withoutReason }).status;
    expect([status(40), status(41), status(70), status(71)]).toEqual(["ok", "warn", "warn", "fail"]);
  });

  it("never reports ok when there was nothing to measure", () => {
    expect(checkInsightUnknownRate({ total: 0, withoutReason: 0 })).toMatchObject({ status: "warn", value: null });
    expect(checkDefaultCategoryShare({ total: 0, defaultCategory: 0 })).toMatchObject({ status: "warn", value: null });
  });
});

describe("default category share", () => {
  it("warns above 40%", () => {
    expect(checkDefaultCategoryShare({ total: 100, defaultCategory: 40 }).status).toBe("ok");
    expect(checkDefaultCategoryShare({ total: 100, defaultCategory: 41 })).toMatchObject({ status: "warn", value: 0.41 });
  });
});

describe("Apify cap hits", () => {
  const actor = "apify~instagram-hashtag-scraper";
  const peak = (max_items: number, day: string, name = actor) =>
    checkApifyCapHits({ actors: [{ actor: name, max_items, max_items_run: { startedAt: `${day}T03:00:00.000Z` } }] }, today);

  it("warns only for a run at the cap that started today", () => {
    expect(peak(150, today)).toMatchObject({ status: "warn", value: 1 });
    expect(peak(149, today)).toMatchObject({ status: "ok", value: 0 });
    const earlier = peak(150, "2026-12-20");
    expect(earlier).toMatchObject({ status: "ok", value: 0 });
    expect(earlier.details.earlier_hits).toHaveLength(1);
  });

  it("names actors without a fixed cap", () => {
    expect(peak(999, today, "clockworks~tiktok-scraper").details.not_checked).toEqual(["clockworks~tiktok-scraper"]);
  });

  it("warns when the stats could not be read", () => {
    expect(checkApifyCapHits({ error: "unavailable" }, today)).toMatchObject({ status: "warn", value: null });
  });

  it("uses the same caps as the scrapers", () => {
    for (const fn of ["fetch-tiktok-trends", "fetch-instagram-trends", "analyze-trends"]) {
      const source = readFileSync(`supabase/functions/${fn}/index.ts`, "utf8");
      const name = source.match(/APIFY_ACTOR = "([^"]+)"/)?.[1] ?? "";
      const cap = Number(source.match(/APIFY_SAFETY_CAP = \{ maxItems: (\d+)/)?.[1]);
      expect(ACTOR_ITEM_CAPS[name], fn).toBe(cap);
    }
  });
});

it("returns one row per list plus the four single checks", () => {
  const rows = evaluateHealth({
    today,
    lists: [7, 14].map((period) => ({ platform: "tiktok", country_code: "US", period, today: 9, previousDays: [9] })),
    insightsWritten: 3,
    usTopics: { total: 10, withoutReason: 1 },
    tiktokRows: { total: 10, defaultCategory: 1 },
    apify: { actors: [] },
  });
  expect(rows.map((r) => r.check_name)).toEqual([
    "list_freshness", "list_freshness", "insights_written", "insight_unknown_rate",
    "default_category_share", "apify_cap_hits",
  ]);
  expect(rows.every((r) => r.status === "ok")).toBe(true);
});
