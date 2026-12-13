// supabase/functions/generate-trend-insights/index.ts
// Daily writer of the "Why is this trending?" texts in topic_insights.
// Picks topics on the live lists that have no text (or one older than 14 days)
// and asks Gemini in two steps: A) a short plain question with Google Search,
// B) a no-tools call that turns A's answer into the structured text. Only
// answers whose step A really searched and whose step B is confident are saved.
// Any Gemini API error makes the run return 500.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import {
  decideInsight,
  extractSourceUrls,
  hasWebSearch,
  needsInsight,
  parseInsightJson,
  type InsightOutcome,
} from "../_shared/insight-decision.ts";

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_TOPICS_PER_RUN = 40;
const MAX_AGE_DAYS = 14;
const RETRY_UNEXPLAINED_AFTER_DAYS = 7; // don't re-ask a topic Gemini couldn't explain every day
const CONCURRENCY = 5;
const START_DEADLINE_MS = 105_000; // stop starting new topics; the response limit is 150s
const MAX_API_ERRORS = 3;
const PLATFORMS = ["tiktok", "instagram", "youtube"] as const;
const COUNTRIES = ["US", "TR"] as const;
const PERIODS = [7, 14, 30] as const;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["explained", "unknown"] },
    reason_en: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["status", "reason_en", "confidence"],
};

class GeminiApiError extends Error {}

interface ListEntry { topic: string; platform: string; country_code: string; period: number; rank: number; fetch_date: string }
interface Candidate { key: string; primary: ListEntry; triples: Map<string, { topic: string; platform: string; country_code: string }> }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);
const topicKey = (s: string) => (s || "").toLowerCase().trim();

async function loadLiveLists(supabase: any): Promise<ListEntry[]> {
  const combos = PLATFORMS.flatMap((platform) =>
    COUNTRIES.flatMap((country) => PERIODS.map((period) => ({ platform, country, period }))));
  const lists = await Promise.all(combos.map(async ({ platform, country, period }) => {
    const { data: latest, error: e1 } = await supabase
      .from("platform_trends").select("fetch_date")
      .eq("platform", platform).eq("country_code", country).eq("period", period)
      .order("fetch_date", { ascending: false }).limit(1).maybeSingle();
    if (e1) throw new Error(`latest fetch_date ${platform}/${country}/${period}: ${e1.message}`);
    if (!latest?.fetch_date) return [];
    const { data, error: e2 } = await supabase
      .from("platform_trends").select("topic, rank")
      .eq("platform", platform).eq("country_code", country).eq("period", period)
      .eq("fetch_date", latest.fetch_date)
      .order("rank", { ascending: true }).order("id", { ascending: true }).limit(1000);
    if (e2) throw new Error(`list ${platform}/${country}/${period}: ${e2.message}`);
    return (data || []).map((r: any): ListEntry => ({
      topic: r.topic, platform, country_code: country, period,
      rank: r.rank ?? 9999, fetch_date: latest.fetch_date,
    }));
  }));
  return lists.flat();
}

async function loadAll(supabase: any, table: string, columns: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns)
      .order(table === "topic_insights" ? "id" : "topic_key", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const cleanCaption = (s: unknown) =>
  [...String(s ?? "").replace(/\s+/g, " ").trim()].slice(0, 300).join("");

async function collectCaptions(supabase: any, e: ListEntry): Promise<string[]> {
  let raw: unknown[] = [];
  if (e.platform === "tiktok") {
    const { data } = await supabase.from("tiktok_trends").select("top_videos")
      .eq("hashtag", e.topic).eq("country_code", e.country_code)
      .not("top_videos", "is", null)
      .order("fetch_date", { ascending: false }).limit(3);
    raw = (data || []).flatMap((r: any) => (Array.isArray(r.top_videos) ? r.top_videos : []).map((v: any) => v?.desc));
  } else {
    const { data: row } = await supabase.from("platform_trends").select("related_videos")
      .eq("platform", e.platform).eq("country_code", e.country_code).eq("period", e.period)
      .eq("fetch_date", e.fetch_date).eq("topic", e.topic).limit(1).maybeSingle();
    const related: any[] = Array.isArray(row?.related_videos) ? row.related_videos : [];
    if (e.platform === "instagram") {
      const reelIds = related.map((v) => v?.reel_id).filter(Boolean).slice(0, 10);
      if (reelIds.length > 0) {
        const { data } = await supabase.from("instagram_reels_raw").select("caption_text")
          .in("reel_id", reelIds);
        raw = (data || []).map((r: any) => r.caption_text);
      }
      if (raw.filter(Boolean).length === 0) {
        const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
        const { data } = await supabase.from("instagram_reels_raw").select("caption_text")
          .gte("scraped_at", since).eq("query_lang", e.country_code)
          .contains("hashtags", JSON.stringify([e.topic]))
          .order("scraped_at", { ascending: false }).limit(5);
        raw = (data || []).map((r: any) => r.caption_text);
      }
    } else {
      raw = related.map((v) => v?.title);
      if (raw.filter(Boolean).length === 0) {
        const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
        const { data } = await supabase.from("youtube_trends_raw").select("title")
          .eq("country_code", e.country_code).gte("fetch_date", since)
          .ilike("title", `%${escapeLike(e.topic)}%`)
          .order("fetch_date", { ascending: false }).limit(20);
        raw = (data || []).map((r: any) => r.title);
      }
    }
  }
  return [...new Set(raw.map(cleanCaption).filter(Boolean))].slice(0, 5);
}

const PLATFORM_NAMES: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
const platformName = (e: ListEntry) => PLATFORM_NAMES[e.platform] ?? e.platform;
const countryName = (e: ListEntry) => (e.country_code === "TR" ? "Turkey" : "the United States");
const topicLabel = (e: ListEntry) => (e.platform === "youtube" ? `"${e.topic}"` : `#${e.topic}`);

/** Step A: short plain question, answered with Google Search. No captions, no JSON. */
function buildSearchPrompt(e: ListEntry, monthYear: string): string {
  return `Why is ${topicLabel(e)} trending on ${platformName(e)} in ${countryName(e)} right now (${monthYear})? Answer in 2 sentences.`;
}

/** Step B: turn step A's answer into the structured text. No tools. */
function buildFormatPrompt(e: ListEntry, searchAnswer: string, urls: string[], captions: string[]): string {
  const captionBlock = captions.length
    ? captions.map((c, i) => `${i + 1}. ${c}`).join("\n")
    : "(no captions available)";
  return `Topic: ${topicLabel(e)}, on the trending list of ${platformName(e)} in ${countryName(e)}.

Search answer:
${searchAnswer}

Sources of the search answer:
${urls.length ? urls.join("\n") : "(none listed)"}

${e.platform === "youtube" ? "Titles" : "Captions"} of popular videos for this topic:
${captionBlock}

Write 1-2 neutral, factual English sentences explaining why this topic is trending, using ONLY facts from the search answer. If the search answer is vague or contradicts the captions, set status to "unknown", reason_en to an empty string and confidence to "low".

Answer only with a JSON object: {"status": "explained" | "unknown", "reason_en": string, "confidence": "high" | "medium" | "low"}`;
}

/** One generateContent call; returns the first candidate (or null). Throws GeminiApiError on API failure. */
async function callGemini(apiKey: string, payload: Record<string, unknown>): Promise<any> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const body = JSON.stringify(payload);
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2000));
    let resp: Response;
    try {
      resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal: AbortSignal.timeout(40_000),
      });
    } catch (err) {
      lastErr = `request failed: ${(err as Error).message}`;
      continue;
    }
    const raw = await resp.text();
    if (!resp.ok) {
      lastErr = `HTTP ${resp.status}: ${raw.slice(0, 500)}`;
      if (resp.status === 429 || resp.status >= 500) continue; // transient: one more try
      break;
    }
    try { return JSON.parse(raw)?.candidates?.[0] ?? null; } catch { return null; }
  }
  throw new GeminiApiError(lastErr);
}

const candidateText = (cand: any): string =>
  (cand?.content?.parts || [])
    .filter((p: any) => typeof p?.text === "string" && !p.thought)
    .map((p: any) => p.text).join("").trim();

async function searchStep(apiKey: string, prompt: string): Promise<{ text: string; queries: unknown; urls: string[] }> {
  const cand = await callGemini(apiKey, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
  });
  return {
    text: candidateText(cand),
    queries: cand?.groundingMetadata?.webSearchQueries,
    urls: extractSourceUrls(cand?.groundingMetadata?.groundingChunks),
  };
}

async function formatStep(apiKey: string, prompt: string): Promise<string> {
  const cand = await callGemini(apiKey, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: RESPONSE_SCHEMA },
  });
  return candidateText(cand);
}

async function writeInsight(supabase: any, c: Candidate, reason: string, sourceUrls: string[], today: string): Promise<number> {
  const source_urls = sourceUrls.length > 0 ? sourceUrls : null;
  const now = new Date().toISOString();
  const { data: existing, error: selErr } = await supabase.from("topic_insights")
    .select("id, topic, platform, country_code, date")
    .ilike("topic", escapeLike(c.primary.topic));
  if (selErr) throw new Error(`read existing ${c.key}: ${selErr.message}`);

  // (topic, platform, country_code, date) is unique, so of several rows for the
  // same topic/platform/country only the newest can move to today's date.
  const newest = new Map<string, any>();
  const haveTriple = new Set<string>();
  for (const r of existing || []) {
    haveTriple.add(`${r.platform}__${r.country_code}`);
    const k = `${r.topic}__${r.platform}__${r.country_code}`;
    const cur = newest.get(k);
    if (!cur || r.date > cur.date) newest.set(k, r);
  }
  const ids = [...newest.values()].map((r) => r.id);
  if (ids.length > 0) {
    const { error } = await supabase.from("topic_insights")
      .update({ reason_en: reason, reason_tr: null, source_urls, date: today, generated_at: now })
      .in("id", ids);
    if (error) throw new Error(`update ${c.key}: ${error.message}`);
  }

  const missing = [...c.triples.values()]
    .filter((t) => !haveTriple.has(`${t.platform}__${t.country_code}`))
    .map((t) => ({
      topic: t.topic, platform: t.platform, country_code: t.country_code,
      date: today, trend_state: "stable", reason_en: reason, reason_tr: null, source_urls, generated_at: now,
    }));
  if (missing.length > 0) {
    const { error } = await supabase.from("topic_insights")
      .upsert(missing, { onConflict: "topic,platform,country_code,date", ignoreDuplicates: true });
    if (error) throw new Error(`insert ${c.key}: ${error.message}`);
  }
  return ids.length + missing.length;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  const started = Date.now();
  const counts = { written: 0, unknown: 0, no_search: 0, parse_fail: 0, api_errors: 0, rows_written: 0 };
  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const today = new Date().toISOString().slice(0, 10);
    const monthYear = new Date().toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

    let limit = MAX_TOPICS_PER_RUN;
    try {
      const body = await req.json();
      const n = Number(body?.limit);
      if (Number.isInteger(n) && n >= 1 && n <= MAX_TOPICS_PER_RUN) limit = n;
    } catch { /* no body */ }

    const [entries, insightRows, attemptRows] = await Promise.all([
      loadLiveLists(supabase),
      loadAll(supabase, "topic_insights", "topic, date"),
      loadAll(supabase, "topic_insight_attempts", "topic_key, attempted_on, outcome"),
    ]);

    const latestInsight = new Map<string, string>();
    for (const r of insightRows) {
      const k = topicKey(r.topic);
      const cur = latestInsight.get(k);
      if (!cur || r.date > cur) latestInsight.set(k, r.date);
    }
    const recentlyUnexplained = new Set<string>(
      attemptRows
        .filter((a: any) => a.outcome !== "written" &&
          !needsInsight(a.attempted_on, today, RETRY_UNEXPLAINED_AFTER_DAYS - 1))
        .map((a: any) => a.topic_key),
    );

    const byKey = new Map<string, Candidate>();
    for (const e of entries) {
      const key = topicKey(e.topic);
      if (!key) continue;
      let c = byKey.get(key);
      if (!c) { c = { key, primary: e, triples: new Map() }; byKey.set(key, c); }
      if (e.rank < c.primary.rank || (e.rank === c.primary.rank && e.period < c.primary.period)) c.primary = e;
      const t = `${e.platform}__${e.country_code}`;
      if (!c.triples.has(t)) c.triples.set(t, { topic: e.topic, platform: e.platform, country_code: e.country_code });
    }

    const needing = [...byKey.values()].filter((c) => needsInsight(latestInsight.get(c.key), today, MAX_AGE_DAYS));
    const eligible = needing
      .filter((c) => !recentlyUnexplained.has(c.key))
      .sort((a, b) => a.primary.rank - b.primary.rank || a.primary.period - b.primary.period || a.key.localeCompare(b.key));
    const batch = eligible.slice(0, limit);
    console.log(`topics on live lists=${byKey.size} needing a text=${needing.length} eligible=${eligible.length} this run=${batch.length}`);

    const apiErrors: string[] = [];
    const samples: Array<{ topic: string; platform: string; country_code: string; reason_en: string; source_urls: string[] }> = [];
    const attempts: Array<{ topic_key: string; attempted_on: string; outcome: string }> = [];
    let notStarted = 0;
    let processed = 0;
    let next = 0;

    const worker = async () => {
      while (next < batch.length) {
        const c = batch[next++];
        if (apiErrors.length >= MAX_API_ERRORS || Date.now() - started > START_DEADLINE_MS) { notStarted++; continue; }
        try {
          // Step A: search. Without a reported web search nothing else is asked.
          const search = await searchStep(apiKey, buildSearchPrompt(c.primary, monthYear));
          let parsed = null as ReturnType<typeof parseInsightJson>;
          let captionCount = 0;
          if (hasWebSearch(search.queries)) {
            if (!search.text) {
              parsed = { status: "unknown", reason_en: "", confidence: "low" };
            } else {
              // Step B: format, using only step A's answer plus captions as a cross-check.
              const captions = await collectCaptions(supabase, c.primary);
              captionCount = captions.length;
              const prompt = buildFormatPrompt(c.primary, search.text, search.urls, captions);
              parsed = parseInsightJson(await formatStep(apiKey, prompt));
              if (!parsed) parsed = parseInsightJson(await formatStep(apiKey, prompt)); // one retry on unparseable output
            }
          }
          const outcome: InsightOutcome = decideInsight(parsed, search.queries);
          if (outcome === "written" && parsed) {
            counts.rows_written += await writeInsight(supabase, c, parsed.reason_en, search.urls, today);
            samples.push({ topic: c.primary.topic, platform: c.primary.platform, country_code: c.primary.country_code, reason_en: parsed.reason_en, source_urls: search.urls });
          }
          counts[outcome]++;
          processed++;
          // Only "couldn't explain it" outcomes rest for a week. no_search means the
          // model skipped the web search this time, so the topic stays eligible.
          if (outcome === "unknown" || outcome === "parse_fail") {
            attempts.push({ topic_key: c.key, attempted_on: today, outcome });
          }
          console.log(`${outcome}: ${c.primary.platform}/${c.primary.country_code} ${c.primary.topic} (captions=${captionCount} sources=${search.urls.length})`);
        } catch (err) {
          if (err instanceof GeminiApiError) {
            counts.api_errors++;
            apiErrors.push(`${c.primary.topic}: ${err.message}`);
            console.error(`Gemini API error for ${c.primary.topic}: ${err.message}`);
          } else {
            throw err;
          }
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    if (attempts.length > 0) {
      const { error } = await supabase.from("topic_insight_attempts").upsert(attempts, { onConflict: "topic_key" });
      if (error) console.error(`Saving attempts failed: ${error.message}`);
    }

    const summary = {
      ...counts,
      attempted: processed,
      not_started: notStarted,
      still_waiting: Math.max(0, eligible.length - counts.written - counts.unknown - counts.parse_fail),
      model: GEMINI_MODEL,
      seconds: Math.round((Date.now() - started) / 1000),
      samples: samples.slice(0, 10),
    };
    console.log("generate-trend-insights done", JSON.stringify({ ...summary, samples: undefined }));

    if (apiErrors.length > 0) return json({ error: "Gemini API error", api_error_details: apiErrors, ...summary }, 500);
    return json(summary);
  } catch (e) {
    console.error("generate-trend-insights failed:", (e as Error).message, JSON.stringify(counts));
    return json({ error: (e as Error).message, ...counts }, 500);
  }
});
