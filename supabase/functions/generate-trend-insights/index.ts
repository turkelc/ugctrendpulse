// supabase/functions/generate-trend-insights/index.ts
// Daily writer of the "Why is this trending?" texts in topic_insights.
// Picks US-list topics (including shared US/TR topics) that have no text (or
// one older than 14 days). TR-only topics never consume the daily budget.
// 1) Context step: Gemini explains the topic from the captions, titles and
//    descriptions of up to 10 of its stored videos (no tools).
// 2) Search step, only for topics step 1 could not explain and at most
//    MAX_GROUNDED_PER_RUN times per run: A) a short plain question with Google
//    Search, B) a no-tools call that turns A's answer into the structured text.
// Texts newer than 14 days are never overwritten. A failed Gemini request is
// retried (3 attempts); an error that survives makes the run return 500.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import {
  decideContextInsight,
  decideInsight,
  GEMINI_ATTEMPTS,
  geminiRetryDelayMs,
  isRetryableGeminiFailure,
  extractSourceUrls,
  hasWebSearch,
  mayOverwriteInsight,
  needsInsight,
  parseInsightJson,
  type InsightOutcome,
} from "../_shared/insight-decision.ts";
import { buildContextPrompt, buildFormatPrompt, buildSearchPrompt, RESPONSE_SCHEMA } from "./prompts.ts";
import { topicKey, usTopicKeys } from "../_shared/us-topics.ts";

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_TOPICS_PER_RUN = 150;
const MAX_AGE_DAYS = 14;
const RETRY_UNEXPLAINED_AFTER_DAYS = 7; // don't re-ask a topic Gemini couldn't explain every day
const MAX_GROUNDED_PER_RUN = 30; // Google Search calls per run
const MAX_CONTEXT_VIDEOS = 10;
const CONCURRENCY = 6;
const START_DEADLINE_MS = 105_000; // stop starting new topics; the response limit is 150s
const MAX_API_ERRORS = 3;
const PLATFORMS = ["tiktok", "instagram", "youtube"] as const;
const COUNTRIES = ["US", "TR"] as const;
const PERIODS = [7, 14, 30] as const;

const RequestSchema = z.object({
  limit: z.number().int().min(1).max(MAX_TOPICS_PER_RUN).optional(),
  only_unknown: z.boolean().optional(),
  retry_unknown: z.boolean().optional(),
  platform: z.enum(PLATFORMS).optional(),
  country_code: z.enum(COUNTRIES).optional(),
  topics: z.array(z.string().trim().min(1).max(200)).max(MAX_TOPICS_PER_RUN).optional(),
}).strict();

class GeminiApiError extends Error {}

interface ListEntry { topic: string; platform: string; country_code: string; period: number; rank: number; fetch_date: string }
interface Candidate { key: string; primary: ListEntry; triples: Map<string, { topic: string; platform: string; country_code: string }> }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

async function loadLiveLists(supabase: any, platformFilter?: string, countryFilter?: string): Promise<ListEntry[]> {
  const platforms = platformFilter ? [platformFilter] : PLATFORMS;
  const countries = countryFilter ? [countryFilter] : COUNTRIES;
  const combos = platforms.flatMap((platform) =>
    countries.flatMap((country) => PERIODS.map((period) => ({ platform, country, period }))));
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

const cleanText = (s: unknown, max = 400) =>
  [...String(s ?? "").replace(/\s+/g, " ").trim()].slice(0, max).join("");

/** Captions, titles and descriptions of up to MAX_CONTEXT_VIDEOS stored videos of the topic. */
async function collectContext(supabase: any, e: ListEntry): Promise<string[]> {
  const raw: unknown[] = [];
  if (e.platform === "tiktok") {
    const { data } = await supabase.from("tiktok_trends").select("top_videos")
      .eq("hashtag", e.topic).not("top_videos", "is", null)
      .order("fetch_date", { ascending: false }).limit(6);
    const seen = new Set<string>();
    for (const r of data || []) {
      for (const v of Array.isArray(r.top_videos) ? r.top_videos : []) {
        const id = String(v?.id || v?.url || "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const desc = String(v?.desc ?? "");
        const lower = desc.toLowerCase();
        const extraTags = (Array.isArray(v?.hashtags) ? v.hashtags : [])
          .filter((h: unknown) => typeof h === "string" && !lower.includes(`#${h}`))
          .map((h: string) => `#${h}`).join(" ");
        raw.push(`${desc} ${extraTags}`);
      }
    }
  } else {
    const { data: row } = await supabase.from("platform_trends").select("related_videos")
      .eq("platform", e.platform).eq("country_code", e.country_code).eq("period", e.period)
      .eq("fetch_date", e.fetch_date).eq("topic", e.topic).limit(1).maybeSingle();
    const related: any[] = Array.isArray(row?.related_videos) ? row.related_videos : [];
    if (e.platform === "instagram") {
      const reelIds = related.map((v) => v?.reel_id).filter(Boolean).slice(0, MAX_CONTEXT_VIDEOS);
      if (reelIds.length > 0) {
        const { data } = await supabase.from("instagram_reels_raw").select("caption_text")
          .in("reel_id", reelIds);
        raw.push(...(data || []).map((r: any) => r.caption_text));
      }
      if (raw.filter(Boolean).length < 3) {
        const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
        const { data } = await supabase.from("instagram_reels_raw").select("caption_text")
          .gte("scraped_at", since).eq("query_lang", e.country_code)
          .contains("hashtags", JSON.stringify([e.topic]))
          .order("scraped_at", { ascending: false }).limit(MAX_CONTEXT_VIDEOS);
        raw.push(...(data || []).map((r: any) => r.caption_text));
      }
    } else {
      const ids = related.map((v) => v?.video_id).filter(Boolean).slice(0, MAX_CONTEXT_VIDEOS);
      const byId = new Map<string, string>();
      if (ids.length > 0) {
        const { data } = await supabase.from("youtube_trends_raw").select("video_id, title, description")
          .in("video_id", ids).order("fetch_date", { ascending: false }).limit(60);
        for (const r of data || []) {
          if (!byId.has(r.video_id)) byId.set(r.video_id, `${r.title ?? ""} — ${cleanText(r.description, 250)}`);
        }
      }
      for (const v of related) raw.push(byId.get(v?.video_id) ?? v?.title);
      if (raw.filter(Boolean).length < MAX_CONTEXT_VIDEOS) {
        const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
        const { data } = await supabase.from("youtube_trends_raw").select("title, description")
          .eq("country_code", e.country_code).gte("fetch_date", since)
          .ilike("title", `%${escapeLike(e.topic)}%`)
          .order("fetch_date", { ascending: false }).limit(20);
        raw.push(...(data || []).map((r: any) => `${r.title ?? ""} — ${cleanText(r.description, 250)}`));
      }
    }
  }
  return [...new Set(raw.map((t) => cleanText(t)).filter((t) => t.replace(/[—\s]/g, "").length > 0))]
    .slice(0, MAX_CONTEXT_VIDEOS);
}

/**
 * One generateContent call; returns the first candidate (or null). Connection
 * errors, rate limits and 5xx are retried with a growing wait; throws
 * GeminiApiError when every attempt failed or the API rejects the request.
 */
async function callGemini(apiKey: string, payload: Record<string, unknown>, giveUpAt: number): Promise<any> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const body = JSON.stringify(payload);
  let lastErr = "";
  for (let attempt = 1; attempt <= GEMINI_ATTEMPTS; attempt++) {
    if (attempt > 1) {
      if (Date.now() > giveUpAt) { lastErr += " (no time left for another try)"; break; }
      console.warn(`Gemini retry ${attempt}/${GEMINI_ATTEMPTS} after: ${lastErr.slice(0, 200)}`);
      await new Promise((r) => setTimeout(r, geminiRetryDelayMs(attempt)));
    }
    let resp: Response;
    try {
      resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      lastErr = `request failed: ${(err as Error).message}`;
      continue; // connection error or timeout: retryable
    }
    const raw = await resp.text();
    if (!resp.ok) {
      lastErr = `HTTP ${resp.status}: ${raw.slice(0, 500)}`;
      if (isRetryableGeminiFailure(resp.status)) continue;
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

async function searchStep(apiKey: string, prompt: string, giveUpAt: number): Promise<{ text: string; queries: unknown; urls: string[] }> {
  const cand = await callGemini(apiKey, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
  }, giveUpAt);
  return {
    text: candidateText(cand),
    queries: cand?.groundingMetadata?.webSearchQueries,
    urls: extractSourceUrls(cand?.groundingMetadata?.groundingChunks),
  };
}

async function formatStep(apiKey: string, prompt: string, giveUpAt: number): Promise<string> {
  const cand = await callGemini(apiKey, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: RESPONSE_SCHEMA },
  }, giveUpAt);
  return candidateText(cand);
}

async function writeInsight(supabase: any, c: Candidate, reason: string, sourceUrls: string[], today: string): Promise<number> {
  const source_urls = sourceUrls.length > 0 ? sourceUrls : null;
  const now = new Date().toISOString();
  const { data: existing, error: selErr } = await supabase.from("topic_insights")
    .select("id, topic, platform, country_code, date, reason_en")
    .ilike("topic", escapeLike(c.primary.topic));
  if (selErr) throw new Error(`read existing ${c.key}: ${selErr.message}`);

  // (topic, platform, country_code, date) is unique, so of several rows for the
  // same topic/platform/country only the newest can move to today's date.
  // A newest row dated within the last MAX_AGE_DAYS keeps its text.
  const newest = new Map<string, any>();
  const haveTriple = new Set<string>();
  for (const r of existing || []) {
    haveTriple.add(`${r.platform}__${r.country_code}`);
    const k = `${r.topic}__${r.platform}__${r.country_code}`;
    const cur = newest.get(k);
    if (!cur || r.date > cur.date) newest.set(k, r);
  }
  const ids = [...newest.values()]
    .filter((r) => mayOverwriteInsight(r, today, MAX_AGE_DAYS))
    .map((r) => r.id);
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
  const giveUpAt = started + START_DEADLINE_MS + 20_000; // no Gemini retry starts after this
  const counts = {
    written: 0, written_from_videos: 0, written_from_search: 0,
    unknown: 0, no_search: 0, parse_fail: 0, search_cap_reached: 0,
    grounded_calls: 0, api_errors: 0, rows_written: 0,
  };
  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const today = new Date().toISOString().slice(0, 10);
    const monthYear = new Date().toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

    const parsedRequest = RequestSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsedRequest.success) return json({ error: parsedRequest.error.flatten().fieldErrors }, 400);
    const body = parsedRequest.data;
    const limit = body.limit ?? MAX_TOPICS_PER_RUN;
    // A hand run may re-ask topics marked "unknown" within the last week.
    const onlyUnknown = body.only_unknown === true;
    const retryUnknown = onlyUnknown || body.retry_unknown === true;

    const [entries, insightRows, attemptRows] = await Promise.all([
      loadLiveLists(supabase, body.platform, body.country_code),
      loadAll(supabase, "topic_insights", "topic, date, reason_en"),
      loadAll(supabase, "topic_insight_attempts", "topic_key, attempted_on, outcome"),
    ]);

    const latestInsight = new Map<string, string>();
    for (const r of insightRows) {
      if (!r.reason_en || !String(r.reason_en).trim()) continue; // a row with no text does not count as a text
      const k = topicKey(r.topic);
      const cur = latestInsight.get(k);
      if (!cur || r.date > cur) latestInsight.set(k, r.date);
    }
    const recentlyUnexplained = new Set<string>(
      (retryUnknown ? [] : attemptRows)
        .filter((a: any) => a.outcome !== "written" &&
          !needsInsight(a.attempted_on, today, RETRY_UNEXPLAINED_AFTER_DAYS - 1))
        .map((a: any) => a.topic_key),
    );

    const requestedTopicKeys = body.topics ? new Set(body.topics.map(topicKey)) : null;
    const scopedEntries = requestedTopicKeys
      ? entries.filter((e) => requestedTopicKeys.has(topicKey(e.topic)))
      : entries;

    const byKey = new Map<string, Candidate>();
    for (const e of scopedEntries) {
      const key = topicKey(e.topic);
      if (!key) continue;
      let c = byKey.get(key);
      if (!c) { c = { key, primary: e, triples: new Map() }; byKey.set(key, c); }
      const entryIsUs = e.country_code === "US";
      const primaryIsUs = c.primary.country_code === "US";
      if ((entryIsUs && !primaryIsUs) || (entryIsUs === primaryIsUs &&
        (e.rank < c.primary.rank || (e.rank === c.primary.rank && e.period < c.primary.period)))) c.primary = e;
      const t = `${e.platform}__${e.country_code}`;
      if (!c.triples.has(t)) c.triples.set(t, { topic: e.topic, platform: e.platform, country_code: e.country_code });
    }

    const eligibleUsTopics = usTopicKeys(scopedEntries);
    const usCandidates = [...byKey.values()].filter((c) => eligibleUsTopics.has(c.key));
    const trOnlySkipped = byKey.size - usCandidates.length;
    const needing = usCandidates.filter((c) => needsInsight(latestInsight.get(c.key), today, MAX_AGE_DAYS));
    const markedUnknown = new Set<string>(
      attemptRows.filter((a: any) => a.outcome !== "written").map((a: any) => a.topic_key),
    );
    const eligible = needing
      .filter((c) => (onlyUnknown ? markedUnknown.has(c.key) : !recentlyUnexplained.has(c.key)))
      .sort((a, b) => a.primary.rank - b.primary.rank || a.primary.period - b.primary.period || a.key.localeCompare(b.key));
    const batch = eligible.slice(0, limit);
    console.log(`topics on live lists=${byKey.size} US-eligible=${usCandidates.length} TR-only skipped=${trOnlySkipped} needing a text=${needing.length} eligible=${eligible.length} this run=${batch.length} daily limit=${limit}`);

    const apiErrors: string[] = [];
    const samples: Array<{ topic: string; platform: string; country_code: string; from: string; reason_en: string; source_urls: string[] }> = [];
    const results: Array<{
      topic: string; platform: string; country_code: string; outcome: string;
      video_context_produced_reason: boolean; grounded_search_used: boolean;
      reason_en: string | null; source_urls: string[];
    }> = [];
    const attempts: Array<{ topic_key: string; attempted_on: string; outcome: string }> = [];
    const writtenKeys: string[] = [];
    let notStarted = 0;
    let processed = 0;
    let next = 0;

    const worker = async () => {
      while (next < batch.length) {
        const c = batch[next++];
        if (apiErrors.length >= MAX_API_ERRORS || Date.now() - started > START_DEADLINE_MS) { notStarted++; continue; }
        try {
          type Outcome = InsightOutcome | "search_cap_reached";
          let outcome: Outcome = "unknown";
          let parsed = null as ReturnType<typeof parseInsightJson>;
          let urls: string[] = [];
          let from: "videos" | "search" = "videos";
          let videoContextProducedReason = false;
          let groundedSearchUsed = false;

          // Step 1: explain the topic from its own stored videos.
          const context = await collectContext(supabase, c.primary);
          if (context.length > 0) {
            const prompt = buildContextPrompt(c.primary, context, monthYear);
            parsed = parseInsightJson(await formatStep(apiKey, prompt, giveUpAt));
            if (!parsed) parsed = parseInsightJson(await formatStep(apiKey, prompt, giveUpAt)); // one retry on unparseable output
            outcome = decideContextInsight(parsed);
            videoContextProducedReason = outcome === "written";
          }

          // Step 2: only what the videos could not explain is searched on the web.
          if (outcome !== "written") {
            if (counts.grounded_calls >= MAX_GROUNDED_PER_RUN) {
              outcome = "search_cap_reached";
            } else {
              counts.grounded_calls++;
              from = "search";
              parsed = null;
              const search = await searchStep(apiKey, buildSearchPrompt(c.primary, monthYear), giveUpAt);
              urls = search.urls;
              groundedSearchUsed = hasWebSearch(search.queries);
              if (groundedSearchUsed) {
                if (!search.text) {
                  parsed = { status: "unknown", trigger: "", reason_en: "", confidence: "low" };
                } else {
                  const prompt = buildFormatPrompt(c.primary, search.text, search.urls, context.slice(0, 5));
                  parsed = parseInsightJson(await formatStep(apiKey, prompt, giveUpAt));
                  if (!parsed) parsed = parseInsightJson(await formatStep(apiKey, prompt, giveUpAt));
                }
              }
              outcome = decideInsight(parsed, search.queries);
            }
          }

          if (outcome === "written" && parsed) {
            // Read the counter after the await; `+= await` captures its old value
            // before concurrent workers finish and undercounts the saved rows.
            const rowsWritten = await writeInsight(supabase, c, parsed.reason_en, urls, today);
            counts.rows_written += rowsWritten;
            counts[from === "videos" ? "written_from_videos" : "written_from_search"]++;
            writtenKeys.push(c.key);
            samples.push({ topic: c.primary.topic, platform: c.primary.platform, country_code: c.primary.country_code, from, reason_en: parsed.reason_en, source_urls: urls });
          }
          results.push({
            topic: c.primary.topic, platform: c.primary.platform, country_code: c.primary.country_code,
            outcome, video_context_produced_reason: videoContextProducedReason,
            grounded_search_used: groundedSearchUsed,
            reason_en: outcome === "written" && parsed ? parsed.reason_en : null,
            source_urls: urls,
          });
          counts[outcome]++;
          processed++;
          // Only "couldn't explain it" outcomes rest for a week. no_search (the model
          // skipped the web search) and search_cap_reached keep the topic eligible.
          if (outcome === "unknown" || outcome === "parse_fail") {
            attempts.push({ topic_key: c.key, attempted_on: today, outcome });
          }
          console.log(`${outcome}${outcome === "written" ? ` (${from})` : ""}: ${c.primary.platform}/${c.primary.country_code} ${c.primary.topic} (videos=${context.length} sources=${urls.length})`);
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

    // A topic that now has a text is no longer "unknown".
    if (writtenKeys.length > 0) {
      const { error } = await supabase.from("topic_insight_attempts").delete().in("topic_key", writtenKeys);
      if (error) console.error(`Clearing old attempts failed: ${error.message}`);
    }

    const summary = {
      ...counts,
      attempted: processed,
      not_started: notStarted,
      daily_limit: limit,
      tr_only_skipped: trOnlySkipped,
      still_waiting: Math.max(0, eligible.length - counts.written - counts.unknown - counts.parse_fail),
      model: GEMINI_MODEL,
      seconds: Math.round((Date.now() - started) / 1000),
      requested_topics_not_found: body.topics?.filter((topic) => !byKey.has(topicKey(topic))) ?? [],
      results: results.sort((a, b) => a.topic.localeCompare(b.topic)),
      samples: samples.slice(0, 40),
    };
    console.log("generate-trend-insights done", JSON.stringify({ ...summary, samples: undefined, results: undefined }));

    if (apiErrors.length > 0) return json({ error: "Gemini API error", api_error_details: apiErrors, ...summary }, 500);
    return json(summary);
  } catch (e) {
    console.error("generate-trend-insights failed:", (e as Error).message, JSON.stringify(counts));
    return json({ error: (e as Error).message, ...counts }, 500);
  }
});
