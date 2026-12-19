import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { apifyRunUrl, logApifyItemCapHit } from "../_shared/apify-cap.ts";
import { createLimiter, instagramMediaUrl, saveThumbnail } from "../_shared/thumbnails.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Usernames whose reels are excluded from ingestion entirely.
const USERNAME_BLACKLIST = new Set<string>([
  "salihyolusever",
]);

const APIFY_ACTOR = "apify~instagram-hashtag-scraper";
// 1.5x the 14-day peak (100 items, $0.23); resultsLimit stays unchanged.
const APIFY_SAFETY_CAP = { maxItems: 150, maxTotalChargeUsd: 0.35 };

const KEYWORDS: { query: string; category: string; lang: "US" | "TR" }[] = [
  // Apparel & Accessories
  { query: "fashion", category: "Apparel & Accessories", lang: "US" },
  { query: "ootd", category: "Apparel & Accessories", lang: "US" },
  { query: "streetwear", category: "Apparel & Accessories", lang: "US" },
  { query: "moda", category: "Apparel & Accessories", lang: "TR" },
  { query: "kombin", category: "Apparel & Accessories", lang: "TR" },
  { query: "sokakmodasi", category: "Apparel & Accessories", lang: "TR" },
  // Beauty & Personal Care
  { query: "skincare", category: "Beauty & Personal Care", lang: "US" },
  { query: "makeup", category: "Beauty & Personal Care", lang: "US" },
  { query: "grwm", category: "Beauty & Personal Care", lang: "US" },
  { query: "ciltbakimi", category: "Beauty & Personal Care", lang: "TR" },
  { query: "makyaj", category: "Beauty & Personal Care", lang: "TR" },
  { query: "guzellik", category: "Beauty & Personal Care", lang: "TR" },
  // Pets & Animals
  { query: "pets", category: "Pets & Animals", lang: "US" },
  { query: "dogs", category: "Pets & Animals", lang: "US" },
  { query: "cats", category: "Pets & Animals", lang: "US" },
  { query: "kedi", category: "Pets & Animals", lang: "TR" },
  { query: "kopek", category: "Pets & Animals", lang: "TR" },
  { query: "evcilhayvan", category: "Pets & Animals", lang: "TR" },
  // Gaming
  { query: "gaming", category: "Gaming", lang: "US" },
  { query: "minecraft", category: "Gaming", lang: "US" },
  { query: "fortnite", category: "Gaming", lang: "US" },
  { query: "oyun", category: "Gaming", lang: "TR" },
  { query: "mobiloyun", category: "Gaming", lang: "TR" },
  { query: "yayinci", category: "Gaming", lang: "TR" },
  // Entertainment
  { query: "netflix", category: "Entertainment", lang: "US" },
  { query: "celebrity", category: "Entertainment", lang: "US" },
  { query: "movies", category: "Entertainment", lang: "US" },
  { query: "series", category: "Entertainment", lang: "US" },
  { query: "tvshow", category: "Entertainment", lang: "US" },
  { query: "hbomax", category: "Entertainment", lang: "US" },
  { query: "primevideo", category: "Entertainment", lang: "US" },
  { query: "dizi", category: "Entertainment", lang: "TR" },
  { query: "sinema", category: "Entertainment", lang: "TR" },
  { query: "magazin", category: "Entertainment", lang: "TR" },
  // Food & Beverage
  { query: "food", category: "Food & Beverage", lang: "US" },
  { query: "recipe", category: "Food & Beverage", lang: "US" },
  { query: "cooking", category: "Food & Beverage", lang: "US" },
  { query: "yemek", category: "Food & Beverage", lang: "TR" },
  { query: "tarif", category: "Food & Beverage", lang: "TR" },
  { query: "kahve", category: "Food & Beverage", lang: "TR" },
  // Music
  { query: "music", category: "Music", lang: "US" },
  { query: "newmusic", category: "Music", lang: "US" },
  { query: "concert", category: "Music", lang: "US" },
  { query: "muzik", category: "Music", lang: "TR" },
  { query: "sarki", category: "Music", lang: "TR" },
  { query: "konser", category: "Music", lang: "TR" },
  // Travel & Events
  { query: "travel", category: "Travel & Events", lang: "US" },
  { query: "vacation", category: "Travel & Events", lang: "US" },
  { query: "adventure", category: "Travel & Events", lang: "US" },
  { query: "seyahat", category: "Travel & Events", lang: "TR" },
  { query: "tatil", category: "Travel & Events", lang: "TR" },
  { query: "gezi", category: "Travel & Events", lang: "TR" },
  // Sports
  { query: "sports", category: "Sports", lang: "US" },
  { query: "football", category: "Sports", lang: "US" },
  { query: "basketball", category: "Sports", lang: "US" },
  { query: "fitness", category: "Sports", lang: "US" },
  { query: "gym", category: "Sports", lang: "US" },
  { query: "nba", category: "Sports", lang: "US" },
  { query: "spor", category: "Sports", lang: "TR" },
  { query: "futbol", category: "Sports", lang: "TR" },
  // Autos & Vehicles
  { query: "cars", category: "Autos & Vehicles", lang: "US" },
  { query: "supercars", category: "Autos & Vehicles", lang: "US" },
  { query: "motorcycle", category: "Autos & Vehicles", lang: "US" },
  { query: "araba", category: "Autos & Vehicles", lang: "TR" },
  { query: "otomobil", category: "Autos & Vehicles", lang: "TR" },
  { query: "motorsiklet", category: "Autos & Vehicles", lang: "TR" },
  // Education
  { query: "study", category: "Education", lang: "US" },
  { query: "didyouknow", category: "Education", lang: "US" },
  { query: "college", category: "Education", lang: "US" },
  { query: "school", category: "Education", lang: "US" },
  { query: "egitim", category: "Education", lang: "TR" },
  { query: "bilgi", category: "Education", lang: "TR" },
  { query: "okul", category: "Education", lang: "TR" },
  // How-to & Style
  { query: "diy", category: "How-to & Style", lang: "US" },
  { query: "interiordesign", category: "How-to & Style", lang: "US" },
  { query: "satisfying", category: "How-to & Style", lang: "US" },
  { query: "kendinyap", category: "How-to & Style", lang: "TR" },
  { query: "evdekorasyon", category: "How-to & Style", lang: "TR" },
  { query: "dekorasyon", category: "How-to & Style", lang: "TR" },
  // People & Blogs
  { query: "vlog", category: "People & Blogs", lang: "US" },
  { query: "aesthetic", category: "People & Blogs", lang: "US" },
  { query: "motivation", category: "People & Blogs", lang: "US" },
  { query: "gunluk", category: "People & Blogs", lang: "TR" },
  { query: "yasam", category: "People & Blogs", lang: "TR" },
  { query: "ilham", category: "People & Blogs", lang: "TR" },
  // Science & Technology
  { query: "tech", category: "Science & Technology", lang: "US" },
  { query: "ai", category: "Science & Technology", lang: "US" },
  { query: "science", category: "Science & Technology", lang: "US" },
  { query: "startup", category: "Science & Technology", lang: "US" },
  { query: "teknoloji", category: "Science & Technology", lang: "TR" },
  { query: "yapayzeka", category: "Science & Technology", lang: "TR" },
  { query: "girisim", category: "Science & Technology", lang: "TR" },
  { query: "bilim", category: "Science & Technology", lang: "TR" },
];

function getField(obj: any, path: string): any {
  return path.split(".").reduce((acc, k) => (acc == null ? acc : acc[k]), obj);
}

function firstOf(obj: any, paths: string[]): any {
  for (const p of paths) {
    const v = getField(obj, p);
    if (v !== undefined && v !== null) return v;
  }
  return null;
}

function toTimestamp(v: any): string | null {
  if (v == null) return null;
  if (typeof v === "number") {
    const ms = v < 1e12 ? v * 1000 : v;
    return new Date(ms).toISOString();
  }
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

async function runActor(query: string, token: string, resultsLimit: number): Promise<any[]> {
  const url = apifyRunUrl(APIFY_ACTOR, "run-sync-get-dataset-items", token, APIFY_SAFETY_CAP);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hashtags: [query], resultsType: "reels", resultsLimit }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      console.error(`[${query}] Apify error ${res.status}: ${text.slice(0, 500)}`);
      throw new Error(`Apify ${res.status}: ${text.slice(0, 200)}`);
    }
    const data = await res.json();
    if (Array.isArray(data)) logApifyItemCapHit(`instagram ${query}`, data.length, APIFY_SAFETY_CAP.maxItems);
    return Array.isArray(data) ? data : [];
  } finally {
    clearTimeout(timeout);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const apifyToken = Deno.env.get("APIFY_API_KEY") ?? Deno.env.get("APIFY_TOKEN");
    if (!apifyToken) throw new Error("APIFY_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let body: any = {};
    try { body = await req.json(); } catch { /* no body */ }
    const testMode = body?.testMode === true;
    const filterKw: string[] | null = Array.isArray(body?.keywords) ? body.keywords : null;
    const batchSize = Number.isFinite(body?.batchSize) && body.batchSize > 0 ? Math.floor(body.batchSize) : 10;
    const batchIndex = Number.isFinite(body?.batchIndex) && body.batchIndex >= 0 ? Math.floor(body.batchIndex) : null;

    // Scheduled jobs send no resultsLimit and get 20 reels per keyword; a one-off
    // backfill may ask for up to 100.
    const resultsLimit = Number.isFinite(body?.resultsLimit) ? Math.min(100, Math.max(1, Math.floor(body.resultsLimit))) : 20;

    let keywordsToRun = filterKw
      ? KEYWORDS.filter((k) => filterKw.includes(k.query))
      : KEYWORDS;

    if (batchIndex !== null) {
      const start = batchIndex * batchSize;
      keywordsToRun = keywordsToRun.slice(start, start + batchSize);
    }

    const summary: Record<string, number> = {};
    let totalInserted = 0;
    let totalErrors = 0;
    const failures: Record<string, string> = {};
    // Thumbnails are downloaded while Apify's image links are still fresh, a few
    // at a time across the whole batch.
    const thumbLimit = createLimiter(5);
    const thumbs = { uploaded: 0, existing: 0, failed: 0 };
    const thumbFailSamples: string[] = [];

    // Keywords run a few at a time so a batch finishes well inside the 150s
    // response limit and the caller receives the real status instead of a 504.
    const CONCURRENCY = 5;
    const processKeyword = async (kw: (typeof KEYWORDS)[number]) => {
      try {
        const items = await runActor(kw.query, apifyToken, resultsLimit);
        const rows = items
          .map((it: any) => {
            const reelId = firstOf(it, ["id", "shortCode", "pk", "code"]);
            if (!reelId) return null;
            const uname = firstOf(it, ["ownerUsername"]);
            if (uname && USERNAME_BLACKLIST.has(String(uname).toLowerCase())) return null;
            const hashtagsRaw = firstOf(it, ["hashtags", "caption.hashtags"]);
            return {
              reel_id: String(reelId),
              query_keyword: kw.query,
              query_category: kw.category,
              query_lang: kw.lang,
              taken_at: toTimestamp(firstOf(it, ["timestamp", "taken_at_date", "taken_at"])),
              ig_play_count: null,
              like_count: firstOf(it, ["likesCount"]) ?? null,
              share_count: null,
              comment_count: firstOf(it, ["commentsCount"]) ?? null,
              hashtags: Array.isArray(hashtagsRaw) ? hashtagsRaw : null,
              caption_text: firstOf(it, ["caption"]) ?? null,
              username: firstOf(it, ["ownerUsername"]) ?? null,
              thumbnail_url: null as string | null,
              _display: firstOf(it, ["displayUrl", "thumbnailUrl"]) as string | null,
              video_url: firstOf(it, ["url"]) ?? null,
              scraped_at: new Date().toISOString(),
            };
          })
          .filter((r: any) => r !== null);

        if (rows.length === 0) {
          // The actor reports a failed scrape as an empty dataset or as error items.
          const actorError = items.find((it: any) => it?.error || it?.errorDescription);
          throw new Error(
            actorError
              ? `Apify actor error: ${String(actorError.errorDescription ?? actorError.error).slice(0, 200)}`
              : "Apify returned no reels",
          );
        }

        // thumbnail_url is only set once the file is confirmed in storage.
        await Promise.all(rows.map((r: any) => thumbLimit(async () => {
          const display = r._display;
          delete r._display;
          if (testMode) return;
          const res = await saveThumbnail(supabase, "instagram", r.reel_id, [display, instagramMediaUrl(r.video_url)]);
          r.thumbnail_url = res.url;
          if (res.status === "uploaded") thumbs.uploaded++;
          else if (res.status === "exists") thumbs.existing++;
          else {
            thumbs.failed++;
            if (thumbFailSamples.length < 5) thumbFailSamples.push(`${r.reel_id}: ${res.reason}`);
          }
        })));

        if (!testMode) {
          const { error } = await supabase
            .from("instagram_reels_raw")
            .upsert(rows, { onConflict: "reel_id" });
          if (error) throw error;
        }
        summary[kw.query] = rows.length;
        totalInserted += rows.length;
        console.log(`[${kw.lang}] ${kw.query} (${kw.category}): ${rows.length} reels`);
      } catch (e) {
        totalErrors++;
        summary[kw.query] = -1;
        const msg = e instanceof Error ? e.message : String((e as any)?.message ?? e);
        failures[kw.query] = msg;
        console.error(`[${kw.lang}] ${kw.query} FAILED:`, msg);
      }
    };

    const queue = [...keywordsToRun];
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        for (let kw = queue.shift(); kw; kw = queue.shift()) await processKeyword(kw);
      }),
    );

    console.log(`thumbnails: uploaded=${thumbs.uploaded} existing=${thumbs.existing} failed=${thumbs.failed}`);
    if (thumbs.failed > 0) console.error(`thumbnail failures (${thumbs.failed}):`, thumbFailSamples.join(" | "));

    // Never report success when a keyword failed or nothing was scraped.
    const failed = totalErrors > 0 || totalInserted === 0;
    if (failed) {
      console.error(
        `fetch-instagram-trends FAILED: ${totalErrors}/${keywordsToRun.length} keywords failed, ${totalInserted} reels scraped`,
      );
    }

    return new Response(
      JSON.stringify({
        success: !failed,
        error: failed
          ? `${totalErrors}/${keywordsToRun.length} keywords failed, ${totalInserted} reels scraped`
          : undefined,
        failures: failed ? failures : undefined,
        test_mode: testMode,
        total_inserted: totalInserted,
        thumbnails: thumbs,
        thumbnail_failure_samples: thumbFailSamples.length ? thumbFailSamples : undefined,
        errors: totalErrors,
        keywords_processed: keywordsToRun.length,
        batch_index: batchIndex,
        batch_size: batchSize,
        results_limit: resultsLimit,
        total_batches: Math.ceil(KEYWORDS.length / batchSize),
        per_keyword: summary,
      }),
      { status: failed ? 500 : 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});