// supabase/functions/generate-trend-insights/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;

// Fetch trending topics that are new or rising
async function fetchCandidates() {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("platform_trends")
    .select("topic, platform, country_code, category, rank, rank_diff, view_count, is_new, fetch_date")
    .eq("period", 7)
    .eq("fetch_date", today)
    .or("is_new.eq.true,rank_diff.lt.-1")
    .order("rank", { ascending: true })
    .limit(100);

  if (error) throw error;
  return data;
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

// Generate reason using Claude with web search
async function generateReason(topic: string, platform: string, category: string): Promise<{ en: string; tr: string } | null> {
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 4000,
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search",
          },
        ],
        messages: [
          {
            role: "user",
            content: `You are a social media trend analyst. The hashtag "#${topic}" is currently trending on ${platform} in the ${category} category.

Search the web to find out WHY this hashtag is trending right now in April 2026. Look for recent news, events, viral moments, or cultural references that explain the trend.

Then respond with ONLY a JSON object in this exact format, nothing else:
{
  "en": "One sentence explaining why #${topic} is trending on ${platform} right now (max 150 chars)",
  "tr": "Türkçe bir cümle ile #${topic} hashtaginin neden trend olduğunu açıkla (max 150 karakter)"
}

If you cannot find a specific reason, respond with:
{
  "en": null,
  "tr": null
}

IMPORTANT: Your response must be ONLY a valid JSON object. No explanation, no markdown, no code blocks. Start with { and end with }.`,
          },
        ],
      }),
    });

    const rawBody = await response.text();
    if (!response.ok) {
      console.error(`Claude HTTP ${response.status} for ${topic}: ${rawBody.slice(0, 800)}`);
      return null;
    }
    let data: any;
    try {
      data = JSON.parse(rawBody);
    } catch {
      console.error(`Claude non-JSON body for ${topic}: ${rawBody.slice(0, 500)}`);
      return null;
    }
    if (data.error) {
      console.error(`Claude API error for ${topic} (status ${response.status}):`, JSON.stringify(data.error));
      return null;
    }

    const textBlock = data.content?.find((b: any) => b.type === "text");
    if (!textBlock?.text) {
      console.warn(`No text block for ${topic}. stop_reason=${data.stop_reason} blocks=${(data.content || []).map((b: any) => b.type).join(",")}`);
      return null;
    }

    const clean = textBlock.text.replace(/```json|```/g, "").trim();
    let parsed: any = null;
    // Strategy 1: direct parse
    try {
      parsed = JSON.parse(clean);
    } catch {
      // Strategy 2: extract substring between first { and last }
      const first = clean.indexOf("{");
      const last = clean.lastIndexOf("}");
      if (first !== -1 && last > first) {
        const slice = clean.slice(first, last + 1);
        try {
          parsed = JSON.parse(slice);
        } catch {
          console.warn(`Bad JSON for ${topic}: ${clean.slice(0, 200)}`);
          return null;
        }
      } else {
        console.warn(`Bad JSON for ${topic}: ${clean.slice(0, 200)}`);
        return null;
      }
    }

    if (!parsed.en || !parsed.tr) {
      console.log(`Null reason for ${topic} (Claude could not find one)`);
      return null;
    }
    return parsed;
  } catch (e) {
    console.error(`Failed to generate reason for ${topic}:`, e);
    return null;
  }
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

    const batch = toProcess.slice(0, 20);
    const results = [];

    for (const candidate of batch) {
      const reason = await generateReason(
        candidate.topic,
        candidate.platform,
        candidate.category || "General"
      );

      if (reason) {
        results.push({
          topic: candidate.topic,
          platform: candidate.platform,
          country_code: candidate.country_code,
          date: today,
          trend_state: candidate.is_new ? "new" : "rising",
          reason_en: reason.en,
          reason_tr: reason.tr,
        });
      }

      await new Promise((r) => setTimeout(r, 2000));
    }

    if (results.length > 0) {
      const { error } = await supabase
        .from("topic_insights")
        .upsert(results, {
          onConflict: "topic,platform,country_code,date",
        });

      if (error) throw error;
    }

    return new Response(
      JSON.stringify({
        processed: results.length,
        skipped: toProcess.length - results.length,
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