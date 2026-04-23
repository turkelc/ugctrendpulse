// supabase/functions/generate-trend-insights/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;

// Fetch top 30 trending topics per platform.
// TikTok populates is_new / rank_diff so we can filter for new/rising;
// Instagram and YouTube do not, so we just take top-ranked topics.
async function fetchCandidates() {
  const today = new Date().toISOString().split("T")[0];

  const platformConfigs: Array<{ platform: string; useStateFilter: boolean }> = [
    { platform: "tiktok", useStateFilter: true },
    { platform: "instagram", useStateFilter: false },
    { platform: "youtube", useStateFilter: false },
  ];

  const results = await Promise.all(
    platformConfigs.map(async ({ platform, useStateFilter }) => {
      let query = supabase
        .from("platform_trends")
        .select("topic, platform, country_code, category, rank, rank_diff, view_count, is_new, fetch_date")
        .eq("period", 7)
        .eq("fetch_date", today)
        .eq("platform", platform);
      if (useStateFilter) {
        query = query.or("is_new.eq.true,rank_diff.lt.-1,rank.lte.5");
      }
      const { data, error } = await query
        .order("rank", { ascending: true })
        .limit(30);
      if (error) throw error;
      return data || [];
    })
  );

  return results.flat();
}

// Check which topics already have insights for today
async function filterExisting(candidates: any[]) {
  const today = new Date().toISOString().split("T")[0];

  const { data } = await supabase
    .from("topic_insights")
    .select("topic, platform, country_code")
    .eq("date", today);

  const existing = new Set(
    (data || []).map((r: any) => `${r.topic}__${r.platform}__${r.country_code}`)
  );

  return candidates.filter((c) => !existing.has(`${c.topic}__${c.platform}__${c.country_code}`));
}

async function callClaude(body: Record<string, unknown>, topic: string): Promise<any | null> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });
  const rawBody = await response.text();
  if (!response.ok) {
    console.error(`Claude HTTP ${response.status} for ${topic}: ${rawBody.slice(0, 800)}`);
    return null;
  }
  try {
    return JSON.parse(rawBody);
  } catch {
    console.error(`Claude non-JSON body for ${topic}: ${rawBody.slice(0, 500)}`);
    return null;
  }
}

// Step 1: web search — return Claude's plain-text findings
async function researchTopic(topic: string, platform: string, category: string): Promise<string | null> {
  const data = await callClaude({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4000,
    tools: [{ type: "web_search_20250305", name: "web_search" }],
    messages: [
      {
        role: "user",
        content: `You are a social media trend analyst. The hashtag "#${topic}" is currently trending on ${platform} in the ${category} category.

Search the web to find out WHY this hashtag is trending right now in April 2026. Look for recent news, events, viral moments, or cultural references that explain the trend.

Write a short plain-text summary (2-4 sentences) of your findings. Do NOT output JSON. If you cannot find a specific reason, write exactly: NO_REASON_FOUND`,
      },
    ],
  }, topic);
  if (!data) return null;
  if (data.error) {
    console.error(`Claude research error for ${topic}:`, JSON.stringify(data.error));
    return null;
  }
  // Concatenate all text blocks (web_search may produce multiple)
  const text = (data.content || [])
    .filter((b: any) => b.type === "text" && typeof b.text === "string")
    .map((b: any) => b.text)
    .join("\n")
    .trim();
  if (!text) {
    console.warn(`No text from research for ${topic}. stop_reason=${data.stop_reason}`);
    return null;
  }
  return text;
}

// Step 2: convert findings to strict JSON — no tools
async function findingsToJson(topic: string, platform: string, findings: string): Promise<{ en: string; tr: string } | null> {
  if (/NO_REASON_FOUND/i.test(findings)) {
    console.log(`Null reason for ${topic} (research returned NO_REASON_FOUND)`);
    return null;
  }
  const data = await callClaude({
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    messages: [
      {
        role: "user",
        content: `Findings about why #${topic} is trending on ${platform}:
"""
${findings}
"""

Output ONLY a JSON object with this exact shape, nothing else (no markdown, no prose, no code fences):
{"en":"<one sentence in English, max 150 chars>","tr":"<aynı cümle Türkçe, max 150 karakter>"}

If the findings do not explain a clear reason, output exactly: {"en":null,"tr":null}

Start your response with { and end with }.`,
      },
    ],
  }, topic);
  if (!data) return null;
  if (data.error) {
    console.error(`Claude JSON-step error for ${topic}:`, JSON.stringify(data.error));
    return null;
  }
  const textBlock = (data.content || []).find((b: any) => b.type === "text");
  if (!textBlock?.text) {
    console.warn(`No text block in JSON step for ${topic}. stop_reason=${data.stop_reason}`);
    return null;
  }
  const clean = textBlock.text.replace(/```json|```/g, "").trim();
  let parsed: any = null;
  try {
    parsed = JSON.parse(clean);
  } catch {
    const first = clean.indexOf("{");
    const last = clean.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try { parsed = JSON.parse(clean.slice(first, last + 1)); } catch {}
    }
  }
  if (!parsed) {
    console.warn(`Bad JSON for ${topic}: ${clean.slice(0, 200)}`);
    return null;
  }
  if (!parsed.en || !parsed.tr) {
    console.log(`Null reason for ${topic} (JSON step produced nulls)`);
    return null;
  }
  return { en: String(parsed.en), tr: String(parsed.tr) };
}

async function generateReason(topic: string, platform: string, category: string): Promise<{ en: string; tr: string } | null> {
  try {
    const findings = await researchTopic(topic, platform, category);
    if (!findings) return null;
    return await findingsToJson(topic, platform, findings);
  } catch (e) {
    console.error(`Failed to generate reason for ${topic}:`, e);
    return null;
  }
}

// Meaningfulness pre-check: ask Claude (no tools, low tokens) whether the topic
// is a real trend hashtag worth showing to UGC creators, vs a generic word /
// noun / adjective / suffix-heavy Turkish noise word.
// Returns "KEEP", "FILTER", or null if the call failed.
async function classifyTopicMeaningful(topic: string): Promise<"KEEP" | "FILTER" | null> {
  const data = await callClaude({
    model: "claude-sonnet-4-20250514",
    max_tokens: 100,
    messages: [
      {
        role: "user",
        content: `Is "#${topic}" a meaningful trend hashtag for UGC content creators? Consider these rules:
- Return FILTER if it's a generic word, common noun, adjective, or suffix-heavy Turkish word
- Return FILTER if it appears to be related to tragedies, disasters, accidents, violence, or breaking news (e.g. city names trending due to incidents, shooting-related keywords)
- Return FILTER if it's a location name trending due to a negative event
- Return KEEP if it's a genuine content trend, pop culture moment, entertainment, sports achievement, or creative theme
Answer only: KEEP or FILTER`,
      },
    ],
  }, topic);
  if (!data) return null;
  if (data.error) {
    console.error(`Claude classify error for ${topic}:`, JSON.stringify(data.error));
    return null;
  }
  const textBlock = (data.content || []).find((b: any) => b.type === "text");
  const text = (textBlock?.text || "").trim().toUpperCase();
  if (text.includes("FILTER")) return "FILTER";
  if (text.includes("KEEP")) return "KEEP";
  console.warn(`Unclear classification for ${topic}: "${text.slice(0, 80)}"`);
  return null;
}

Deno.serve(async (req) => {
  try {
    // The cron job sends a CRON_SECRET stored in vault.secrets. We read it
    // here via a SECURITY DEFINER RPC so we can validate without exposing vault.
    const provided = req.headers.get("x-cron-secret") ?? "";
    const { data: expected, error: vaultErr } = await supabase.rpc("get_cron_secret");
    if (vaultErr || !expected || provided !== expected) {
      console.error("Auth failed", { hasExpected: !!expected, vaultErr: vaultErr?.message });
      return new Response("Unauthorized", { status: 401 });
    }

    const today = new Date().toISOString().split("T")[0];

    const candidates = await fetchCandidates();
    console.log(`Found ${candidates.length} candidates`);

    const toProcess = await filterExisting(candidates);
    console.log(`Processing ${toProcess.length} new topics`);

    const batch = toProcess.slice(0, 8);
    let processed = 0;
    let filtered = 0;

    for (const candidate of batch) {
      // Step 0: ask Claude whether this topic is meaningful at all.
      const verdict = await classifyTopicMeaningful(candidate.topic);

      if (verdict === "FILTER") {
        const row = {
          topic: candidate.topic,
          platform: candidate.platform,
          country_code: candidate.country_code,
          date: today,
          trend_state: "filtered",
          reason_en: null,
          reason_tr: null,
        };
        const { error } = await supabase
          .from("topic_insights")
          .upsert(row, { onConflict: "topic,platform,country_code,date" });
        if (error) {
          console.error(`Failed to upsert filtered ${candidate.topic}:`, error.message);
        } else {
          filtered++;
          console.log(`Filtered out ${candidate.topic} (${filtered} filtered so far)`);
        }
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }

      // If classification failed (null), be conservative and proceed to reason generation.
      const reason = await generateReason(
        candidate.topic,
        candidate.platform,
        candidate.category || "General"
      );

      if (reason) {
        // Find all platform+country combinations where this topic exists today,
        // so the same reason gets propagated (e.g. tiktok/US + tiktok/TR).
        const { data: siblings, error: sibErr } = await supabase
          .from("platform_trends")
          .select("platform, country_code, is_new")
          .eq("topic", candidate.topic)
          .eq("fetch_date", today);
        if (sibErr) {
          console.error(`Failed to fetch siblings for ${candidate.topic}:`, sibErr.message);
        }

        const combos = new Map<string, { platform: string; country_code: string; is_new: boolean }>();
        // Always include the original candidate combo
        combos.set(`${candidate.platform}__${candidate.country_code}`, {
          platform: candidate.platform,
          country_code: candidate.country_code,
          is_new: !!candidate.is_new,
        });
        for (const s of siblings || []) {
          const key = `${s.platform}__${s.country_code}`;
          if (!combos.has(key)) {
            combos.set(key, {
              platform: s.platform,
              country_code: s.country_code,
              is_new: !!s.is_new,
            });
          }
        }

        const rows = Array.from(combos.values()).map((c) => ({
          topic: candidate.topic,
          platform: c.platform,
          country_code: c.country_code,
          date: today,
          trend_state: c.is_new ? "new" : "rising",
          reason_en: reason.en,
          reason_tr: reason.tr,
        }));

        const { error } = await supabase
          .from("topic_insights")
          .upsert(rows, { onConflict: "topic,platform,country_code,date" });
        if (error) {
          console.error(`Failed to upsert ${candidate.topic}:`, error.message);
        } else {
          processed++;
          console.log(`Saved insight for ${candidate.topic} across ${rows.length} combo(s) (${processed}/${batch.length})`);
        }
      }

      await new Promise((r) => setTimeout(r, 2000));
    }

    return new Response(
      JSON.stringify({
        processed,
        filtered,
        skipped: batch.length - processed,
        total_candidates: candidates.length,
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});