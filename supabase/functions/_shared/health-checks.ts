// Threshold logic of the daily pipeline health run (pipeline-health).
// Pure: takes counts already read from the database, returns one row per check.
// Tested in src/test/healthChecks.test.ts.
import { apifyItemCapHit } from "./apify-cap.ts";

export type HealthStatus = "ok" | "warn" | "fail";

export interface HealthRow {
  check_name: string;
  platform: string | null;
  country_code: string | null;
  value: number | null;
  threshold: number | null;
  status: HealthStatus;
  details: Record<string, unknown>;
}

export interface ListCount {
  platform: string;
  country_code: string;
  period: number;
  today: number;
  /** Row counts of the 7 days before today; days without rows are 0. */
  previousDays: number[];
}

/** The part of an apify-run-stats actor summary the cap check reads. */
export interface ApifyActorPeak {
  actor: string;
  max_items: number;
  max_items_run: { id?: string; startedAt?: string } | null;
}

export interface HealthInput {
  today: string; // YYYY-MM-DD, UTC
  lists: ListCount[];
  insightsWritten: number;
  usTopics: { total: number; withoutReason: number };
  tiktokRows: { total: number; defaultCategory: number };
  /** Error text when apify-run-stats could not be read. */
  apify: { actors: ApifyActorPeak[] } | { error: string };
}

export const LIST_WARN_RATIO = 0.5;
export const UNKNOWN_WARN = 0.4;
export const UNKNOWN_FAIL = 0.7;
export const DEFAULT_CATEGORY_WARN = 0.4;

// maxItems of each scraper. Kept equal to the scrapers' own caps by a test.
export const ACTOR_ITEM_CAPS: Record<string, number> = {
  "data_xplorer~tiktok-trends": 150,
  "apify~instagram-hashtag-scraper": 150,
  "clockworks~tiktok-trends-scraper": 75,
};

const round = (n: number, digits = 4) => Number(n.toFixed(digits));

export function checkListFreshness(list: ListCount): HealthRow {
  // Days without rows are left out: otherwise a list that was down for most of
  // the week would lower its own bar.
  const filled = list.previousDays.filter((n) => n > 0);
  const average = filled.length > 0 ? filled.reduce((a, b) => a + b, 0) / filled.length : null;
  const threshold = average === null ? null : average * LIST_WARN_RATIO;
  const status: HealthStatus =
    list.today === 0 ? "fail" : threshold !== null && list.today < threshold ? "warn" : "ok";
  return {
    check_name: "list_freshness",
    platform: list.platform,
    country_code: list.country_code,
    value: list.today,
    threshold: threshold === null ? null : round(threshold, 1),
    status,
    details: {
      period: list.period,
      average_7d: average === null ? null : round(average, 1),
      days_with_rows: filled.length,
    },
  };
}

export function checkInsightsWritten(written: number): HealthRow {
  return {
    check_name: "insights_written", platform: null, country_code: null,
    value: written, threshold: 1, status: written === 0 ? "fail" : "ok", details: {},
  };
}

export function checkInsightUnknownRate({ total, withoutReason }: HealthInput["usTopics"]): HealthRow {
  const base = { check_name: "insight_unknown_rate", platform: null, country_code: "US" };
  const details = { topics: total, without_reason: withoutReason };
  if (total === 0) {
    return { ...base, value: null, threshold: UNKNOWN_WARN, status: "warn", details: { ...details, note: "No US topics listed today" } };
  }
  const share = withoutReason / total;
  const status: HealthStatus = share > UNKNOWN_FAIL ? "fail" : share > UNKNOWN_WARN ? "warn" : "ok";
  return { ...base, value: round(share), threshold: status === "fail" ? UNKNOWN_FAIL : UNKNOWN_WARN, status, details };
}

export function checkDefaultCategoryShare({ total, defaultCategory }: HealthInput["tiktokRows"]): HealthRow {
  const base = { check_name: "default_category_share", platform: "tiktok", country_code: null, threshold: DEFAULT_CATEGORY_WARN };
  const details = { rows: total, default_category: defaultCategory };
  if (total === 0) {
    return { ...base, value: null, status: "warn", details: { ...details, note: "No TikTok rows today" } };
  }
  const share = defaultCategory / total;
  return { ...base, value: round(share), status: share > DEFAULT_CATEGORY_WARN ? "warn" : "ok", details };
}

/**
 * apify-run-stats exposes each actor's largest run of the last 14 days, not a
 * log of cap hits. A hit counts for today when that run started today; an older
 * run at the cap is only noted, because it was reported on its own day.
 */
export function checkApifyCapHits(apify: HealthInput["apify"], today: string): HealthRow {
  const base = { check_name: "apify_cap_hits", platform: null, country_code: null, threshold: 1 };
  if ("error" in apify) {
    return { ...base, value: null, status: "warn", details: { error: apify.error } };
  }
  const hits: unknown[] = [];
  const earlierHits: unknown[] = [];
  const notChecked: string[] = [];
  for (const { actor, max_items, max_items_run } of apify.actors) {
    const cap = ACTOR_ITEM_CAPS[actor];
    if (cap === undefined) { notChecked.push(actor); continue; }
    if (!apifyItemCapHit(max_items, cap)) continue;
    const startedAt = max_items_run?.startedAt ?? "";
    (startedAt.startsWith(today) ? hits : earlierHits)
      .push({ actor, items: max_items, cap, started_at: startedAt || null });
  }
  return {
    ...base,
    value: hits.length,
    status: hits.length > 0 ? "warn" : "ok",
    details: { hits, earlier_hits: earlierHits, not_checked: notChecked },
  };
}

export function evaluateHealth(input: HealthInput): HealthRow[] {
  return [
    ...input.lists.map(checkListFreshness),
    checkInsightsWritten(input.insightsWritten),
    checkInsightUnknownRate(input.usTopics),
    checkDefaultCategoryShare(input.tiktokRows),
    checkApifyCapHits(input.apify, input.today),
  ];
}
