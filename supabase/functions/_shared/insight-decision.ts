// Rules that decide whether a generated "why is this trending" text is saved.
// Pure functions, tested in src/test/insightDecision.test.ts.

export type InsightOutcome = "written" | "unknown" | "no_search" | "parse_fail";

export interface ParsedInsight {
  status: "explained" | "unknown";
  /** The specific recent event behind the trend; empty when the answer names none. */
  trigger: string;
  reason_en: string;
  confidence: "high" | "medium" | "low";
}

/** A topic needs a text when it has none, or its newest one is older than maxAgeDays. */
export function needsInsight(latestDate: string | null | undefined, today: string, maxAgeDays = 14): boolean {
  if (!latestDate) return true;
  const ageMs = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${latestDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(ageMs)) return true;
  return ageMs > maxAgeDays * 86_400_000;
}

/** The write step may fill a row with no text, or replace a text older than maxAgeDays; fresh texts stay. */
export function mayOverwriteInsight(
  existing: { date: string | null | undefined; reason_en: string | null | undefined },
  today: string,
  maxAgeDays = 14,
): boolean {
  if (!existing.reason_en || !existing.reason_en.trim()) return true;
  return needsInsight(existing.date, today, maxAgeDays);
}

/** Returns the model's answer when it is valid JSON of the expected shape, otherwise null. */
export function parseInsightJson(text: string | null | undefined): ParsedInsight | null {
  if (!text) return null;
  const clean = text.replace(/```json|```/g, "").trim();
  let obj: unknown = null;
  try {
    obj = JSON.parse(clean);
  } catch {
    const first = clean.indexOf("{");
    const last = clean.lastIndexOf("}");
    if (first === -1 || last <= first) return null;
    try {
      obj = JSON.parse(clean.slice(first, last + 1));
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;
  if (o.status !== "explained" && o.status !== "unknown") return null;
  if (o.confidence !== "high" && o.confidence !== "medium" && o.confidence !== "low") return null;
  if (typeof o.reason_en !== "string") return null;
  const trigger = typeof o.trigger === "string" ? o.trigger.trim() : "";
  return { status: o.status, trigger, reason_en: o.reason_en.trim(), confidence: o.confidence };
}

/**
 * A text is written only when the search step really searched the web, and the
 * format step's answer parsed, says "explained" with high or medium confidence
 * and names a specific trigger (a general description of the topic is not saved).
 * The search check comes first: without a search the format step is not run at all.
 */
export function decideInsight(
  parsed: ParsedInsight | null,
  webSearchQueries: unknown,
): InsightOutcome {
  if (!hasWebSearch(webSearchQueries)) return "no_search";
  if (!parsed) return "parse_fail";
  if (parsed.status !== "explained" || parsed.confidence === "low" || !parsed.reason_en || !parsed.trigger) return "unknown";
  return "written";
}

/**
 * The first step explains a topic from its own videos, with no web search. Its
 * text is written when the answer parsed, says "explained" with high or medium
 * confidence and names what the videos are about; anything else goes on to the
 * search step.
 */
export function decideContextInsight(parsed: ParsedInsight | null): "written" | "unknown" | "parse_fail" {
  if (!parsed) return "parse_fail";
  if (parsed.status !== "explained" || parsed.confidence === "low" || !parsed.reason_en || !parsed.trigger) return "unknown";
  return "written";
}

/** How many times one Gemini request is sent before it counts as failed. */
export const GEMINI_ATTEMPTS = 3;

/** A connection error (no status), a rate limit or a 5xx is worth another try; other 4xx are not. */
export function isRetryableGeminiFailure(status: number | null): boolean {
  return status === null || status === 429 || status >= 500;
}

/** Wait before attempt number `attempt` (2 or 3): 1.5s, then 4.5s. */
export function geminiRetryDelayMs(attempt: number): number {
  return attempt <= 1 ? 0 : 1500 * 3 ** (attempt - 2);
}

/** True when the search step reports at least one non-empty web search query. */
export function hasWebSearch(webSearchQueries: unknown): boolean {
  return Array.isArray(webSearchQueries) &&
    webSearchQueries.some((q) => typeof q === "string" && q.trim() !== "");
}

/** Unique http(s) source links from the search step's groundingChunks, in order. */
export function extractSourceUrls(groundingChunks: unknown, max = 10): string[] {
  if (!Array.isArray(groundingChunks)) return [];
  const urls: string[] = [];
  for (const chunk of groundingChunks) {
    const uri = (chunk as { web?: { uri?: unknown } } | null)?.web?.uri;
    if (typeof uri !== "string" || !/^https?:\/\//i.test(uri) || urls.includes(uri)) continue;
    urls.push(uri);
    if (urls.length >= max) break;
  }
  return urls;
}
