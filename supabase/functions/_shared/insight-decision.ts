// Rules that decide whether a generated "why is this trending" text is saved.
// Pure functions, tested in src/test/insightDecision.test.ts.

export type InsightOutcome = "written" | "unknown" | "no_search" | "parse_fail";

export interface ParsedInsight {
  status: "explained" | "unknown";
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
  return { status: o.status, reason_en: o.reason_en.trim(), confidence: o.confidence };
}

/**
 * A text is written only when the answer parsed, says "explained" with high or
 * medium confidence, and the model really searched the web for it.
 */
export function decideInsight(
  parsed: ParsedInsight | null,
  webSearchQueries: unknown,
): InsightOutcome {
  if (!parsed) return "parse_fail";
  if (parsed.status !== "explained" || parsed.confidence === "low" || !parsed.reason_en) return "unknown";
  if (!Array.isArray(webSearchQueries) || webSearchQueries.length === 0) return "no_search";
  return "written";
}
