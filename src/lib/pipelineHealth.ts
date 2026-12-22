// Pure helpers for the /status page.
import type { Tables } from "@/integrations/supabase/types";

export type HealthRecord = Tables<"pipeline_health">;
export type HealthStatus = "ok" | "warn" | "fail";

export const HISTORY_DAYS = 14;
const DAY_MS = 86_400_000;

export const CHECKS: { name: string; label: string; description: string }[] = [
  { name: "list_freshness", label: "List freshness", description: "Rows on each list today. Fails at 0, warns below half of the 7-day average." },
  { name: "insights_written", label: "Insights written", description: "Trend explanations written today. Fails at 0." },
  { name: "insight_unknown_rate", label: "Topics without a reason", description: "Share of today's US topics with no explanation. Warns above 40%, fails above 70%." },
  { name: "default_category_share", label: "Default category", description: "Share of today's TikTok rows still in Entertainment or General. Warns above 40%." },
  { name: "apify_cap_hits", label: "Apify cap hits", description: "Scrapers whose largest run reached its item cap today. Warns at 1." },
];

export const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

/** The last `days` UTC dates, newest first, including days without a run. */
export function recentDays(now: Date, days = HISTORY_DAYS): string[] {
  return Array.from({ length: days }, (_, i) => isoDay(new Date(now.getTime() - i * DAY_MS)));
}

export function daysSince(runDate: string, now: Date): number {
  return Math.round((Date.parse(isoDay(now)) - Date.parse(runDate)) / DAY_MS);
}

export function lastRunText(days: number): string {
  if (days <= 0) return "Last run today";
  return `Last run ${days} ${days === 1 ? "day" : "days"} ago`;
}

export function worstStatus(rows: readonly Pick<HealthRecord, "status">[]): HealthStatus | null {
  if (rows.length === 0) return null;
  if (rows.some((r) => r.status === "fail")) return "fail";
  return rows.some((r) => r.status === "warn") ? "warn" : "ok";
}

export function summarize(rows: readonly Pick<HealthRecord, "status">[]): { status: HealthStatus; text: string } {
  const fail = rows.filter((r) => r.status === "fail").length;
  const warn = rows.filter((r) => r.status === "warn").length;
  if (fail === 0 && warn === 0) return { status: "ok", text: "All OK" };
  return { status: fail > 0 ? "fail" : "warn", text: `${fail} fail, ${warn} warn` };
}

const SHARES = new Set(["insight_unknown_rate", "default_category_share"]);

export function formatValue(checkName: string, value: number | null): string {
  if (value === null) return "–";
  return SHARES.has(checkName) ? `${Math.round(value * 1000) / 10}%` : String(value);
}

/** Text of one history cell: problem count for the lists, the value for single checks. */
export function historyCell(checkName: string, rows: readonly HealthRecord[]): string {
  if (rows.length === 0) return "–";
  if (rows.length === 1) return formatValue(checkName, rows[0].value);
  return `${rows.filter((r) => r.status === "ok").length}/${rows.length} ok`;
}
