// Category classifier for topics whose source category is only a default
// ("Entertainment", "General" or none). Asks Gemini for many topics per request
// and caches the answers in topic_categories (source = 'gemini'). Callers can
// supply US-present topic keys to keep TR-only topics out of new AI requests.
// The pure parts are tested in src/test/categoryClassifier.test.ts.

export const CATEGORY_MODEL = "gemini-3.5-flash-lite";
export const CATEGORY_BATCH_SIZE = 50;
const CONCURRENCY = 4;
const LOOKUP_CHUNK = 100;

export const ALLOWED_CATEGORIES = [
  "Gaming", "Food & Beverage", "Beauty & Personal Care", "Entertainment",
  "News & Politics", "Music", "Pets & Animals", "Travel & Events", "Sports",
  "Autos & Vehicles", "Comedy", "Education", "How-to & Style", "People & Blogs",
  "Science & Technology", "Apparel & Accessories",
];

export const CATEGORY_RESPONSE_SCHEMA = {
  type: "array",
  items: {
    type: "object",
    properties: {
      i: { type: "integer" },
      category: { type: "string", enum: ALLOWED_CATEGORIES },
    },
    required: ["i", "category"],
  },
};

export interface CategoryStats {
  needed: number;
  from_saved: number;
  classified: number;
  failed: number;
  api_errors: number;
  skipped_tr_only: number;
}

export interface CategoryState {
  /** lowercased topic -> category, saved or freshly classified */
  cache: Map<string, string>;
  /** lowercased topics already looked up or asked in this run */
  attempted: Set<string>;
  stats: CategoryStats;
}

export const newCategoryState = (): CategoryState => ({
  cache: new Map(),
  attempted: new Set(),
  stats: { needed: 0, from_saved: 0, classified: 0, failed: 0, api_errors: 0, skipped_tr_only: 0 },
});

/** Only default categories are replaced; a specific source category stays. */
export function needsAiCategory(category: string | null | undefined): boolean {
  return !category || category === "Entertainment" || category === "General";
}

/** Restrict new Gemini work to US-present topics when an eligibility set is supplied. */
export function selectTopicsForClassification(topics: string[], usTopics?: ReadonlySet<string>): string[] {
  if (!usTopics) return topics;
  return topics.filter((topic) => usTopics.has(topic.toLowerCase().trim()));
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function buildCategoryPrompt(topics: string[]): string {
  const list = topics.map((t, i) => `${i + 1}. #${t}`).join("\n");
  return `What is the most appropriate category for each of the trending hashtags below? For each one choose exactly one from this list: ${ALLOWED_CATEGORIES.join(", ")}\n\nConsider: if the topic relates to a news event, disaster, accident, city name trending due to an incident, or breaking news — always return 'News & Politics'.\n\nHashtags:\n${list}\n\nAnswer with only a JSON array holding one object per hashtag: {"i": <the hashtag's number>, "category": "<the category name>"}. Nothing else.`;
}

/** Maps the model's JSON answer back to the topics (lowercased). Unknown numbers and categories are dropped. */
export function parseCategoryResponse(text: string | null | undefined, topics: string[]): Map<string, string> {
  const out = new Map<string, string>();
  if (!text) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
  } catch {
    return out;
  }
  if (!Array.isArray(parsed)) return out;
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const { i, category } = item as { i?: unknown; category?: unknown };
    const idx = Number(i);
    if (!Number.isInteger(idx) || idx < 1 || idx > topics.length || typeof category !== "string") continue;
    const raw = category.toLowerCase();
    const match = ALLOWED_CATEGORIES.find((c) => raw.includes(c.toLowerCase()));
    const key = topics[idx - 1].toLowerCase();
    if (match && !out.has(key)) out.set(key, match);
  }
  return out;
}

/** One request for up to CATEGORY_BATCH_SIZE topics. ok=false when the API call itself failed. */
async function classifyBatch(apiKey: string, topics: string[]): Promise<{ ok: boolean; categories: Map<string, string> }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CATEGORY_MODEL}:generateContent`;
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: buildCategoryPrompt(topics) }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: CATEGORY_RESPONSE_SCHEMA },
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2000));
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal: AbortSignal.timeout(40_000),
      });
      const raw = await resp.text();
      if (!resp.ok) {
        console.error(`Gemini category classify failed (${topics.length} topics): HTTP ${resp.status}: ${raw.slice(0, 1000)}`);
        if (resp.status === 429 || resp.status >= 500) continue; // transient: one more try
        return { ok: false, categories: new Map() };
      }
      let text = "";
      try {
        const cand = JSON.parse(raw)?.candidates?.[0];
        text = (cand?.content?.parts || [])
          .filter((p: any) => typeof p?.text === "string" && !p.thought)
          .map((p: any) => p.text).join("");
      } catch { /* handled below as an empty answer */ }
      const categories = parseCategoryResponse(text, topics);
      if (categories.size === 0) {
        console.error(`Gemini category classify: no usable answer for ${topics.length} topics: ${raw.slice(0, 500)}`);
      }
      return { ok: true, categories };
    } catch (e) {
      console.error(`Gemini category classify request error (${topics.length} topics): ${(e as Error).message}`);
    }
  }
  return { ok: false, categories: new Map() };
}

/**
 * Fills state.cache for the given topics: first from topic_categories, then from
 * Gemini in batches (at most maxNew topics asked). Topics Gemini could not place
 * are left out of the cache, so the caller keeps its default category.
 * When usTopics is supplied, saved categories are still loaded for every topic,
 * but only US-present topics in that set can trigger a new Gemini request.
 */
export async function resolveTopicCategories(
  supabase: any,
  apiKey: string | undefined,
  topics: string[],
  state: CategoryState,
  maxNew = Infinity,
  usTopics?: ReadonlySet<string>,
): Promise<{ not_asked: number }> {
  const original = new Map<string, string>();
  for (const t of topics) {
    const key = (t || "").toLowerCase();
    if (key && !state.attempted.has(key) && !original.has(key)) original.set(key, t);
  }
  if (original.size === 0) return { not_asked: 0 };
  state.stats.needed += original.size;

  for (const keys of chunk([...original.keys()], LOOKUP_CHUNK)) {
    const { data, error } = await supabase.from("topic_categories").select("topic, category").in("topic", keys);
    if (error) {
      console.error(`topic_categories lookup failed: ${error.message}`);
      continue;
    }
    for (const r of data || []) {
      if (!r.category || !original.has(r.topic)) continue;
      state.cache.set(r.topic, r.category);
      state.attempted.add(r.topic);
      original.delete(r.topic);
      state.stats.from_saved++;
    }
  }

  const missing = [...original.values()];
  const eligibleForAi = selectTopicsForClassification(missing, usTopics);
  state.stats.skipped_tr_only += missing.length - eligibleForAi.length;
  const toAsk = eligibleForAi.slice(0, maxNew);
  const notAsked = eligibleForAi.length - toAsk.length;
  if (toAsk.length === 0) return { not_asked: notAsked };
  if (!apiKey) {
    console.error("GEMINI_API_KEY not configured; categories keep their defaults");
    state.stats.failed += toAsk.length;
    for (const t of toAsk) state.attempted.add(t.toLowerCase());
    return { not_asked: notAsked };
  }

  const batches = chunk(toAsk, CATEGORY_BATCH_SIZE);
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const batch = batches[next++];
      const { ok, categories } = await classifyBatch(apiKey, batch);
      if (!ok) state.stats.api_errors++;
      for (const t of batch) state.attempted.add(t.toLowerCase());
      state.stats.failed += batch.length - categories.size;
      if (categories.size === 0) continue;
      const rows = [...categories.entries()].map(([topic, category]) => ({ topic, category, source: "gemini" }));
      const { error } = await supabase.from("topic_categories").upsert(rows, { onConflict: "topic" });
      if (error) console.error(`topic_categories save failed: ${error.message}`);
      for (const [topic, category] of categories) state.cache.set(topic, category);
      state.stats.classified += categories.size;
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, worker));
  return { not_asked: notAsked };
}
