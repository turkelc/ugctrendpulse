// Repairs Instagram thumbnails that are missing from storage. Run on demand;
// the daily scrape (fetch-instagram-trends) saves thumbnails as it goes.
//
// mode "datasets"   — re-reads the image links from recent Apify scrape runs
//                     and saves a thumbnail for every reel in them.
// mode "referenced" — checks every reel shown on the latest Instagram trend
//                     cards, tries Instagram's media link for missing files and
//                     blanks thumbnails that still have no file.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { createLimiter, instagramMediaUrl, saveThumbnail, thumbExists, thumbPublicUrl } from "../_shared/thumbnails.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function extractCode(url: string): string | null {
  return url?.match(/\/(?:reel|reels|p|tv)\/([^\/\?#]+)/)?.[1] ?? null;
}
function reelIdOf(item: any): string | null {
  return item?.reel_id ?? item?.thumbnail_url?.match(/\/instagram\/([^\/\?#]+)\.jpg/)?.[1] ?? null;
}

async function apifyGet(path: string, token: string): Promise<any> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`https://api.apify.com/v2/${path}${sep}token=${encodeURIComponent(token)}`);
  if (!res.ok) {
    const text = await res.text();
    console.error(`Apify error ${res.status} on ${path.split("?")[0]}: ${text.slice(0, 500)}`);
    throw new Error(`Apify ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function fromDatasets(supabase: any, token: string, body: any) {
  const since = body?.since ? new Date(body.since) : new Date(Date.now() - 24 * 3600_000);
  const runOffset = Math.max(0, Number(body?.run_offset) || 0);
  const runLimit = Math.min(30, Math.max(1, Number(body?.run_limit) || 15));

  const list = await apifyGet("acts/apify~instagram-hashtag-scraper/runs?desc=1&limit=500", token);
  const runs = (list?.data?.items ?? []).filter(
    (r: any) => r.status === "SUCCEEDED" && new Date(r.startedAt) >= since,
  );
  const slice = runs.slice(runOffset, runOffset + runLimit);

  const display = new Map<string, (string | null)[]>();
  const dsLimit = createLimiter(5);
  await Promise.all(slice.map((r: any) => dsLimit(async () => {
    const items = await apifyGet(`datasets/${r.defaultDatasetId}/items?clean=1&fields=id,shortCode,displayUrl`, token);
    for (const it of Array.isArray(items) ? items : []) {
      const id = it?.id ?? it?.shortCode;
      if (id) display.set(String(id), [it.displayUrl ?? null, instagramMediaUrl(it.shortCode)]);
    }
  })));

  // Only reels we actually stored.
  const ids = [...display.keys()];
  const known = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("instagram_reels_raw").select("reel_id").in("reel_id", ids.slice(i, i + 200));
    if (error) throw error;
    for (const d of data ?? []) known.add(d.reel_id);
  }

  const counts = { uploaded: 0, existing: 0, failed: 0 };
  const samples: string[] = [];
  const limit = createLimiter(5);
  await Promise.all([...known].map((id) => limit(async () => {
    const res = await saveThumbnail(supabase, "instagram", id, display.get(id));
    if (!res.url) {
      counts.failed++;
      if (samples.length < 5) samples.push(`${id}: ${res.reason}`);
      return;
    }
    if (res.status === "uploaded") counts.uploaded++; else counts.existing++;
    const { error } = await supabase.from("instagram_reels_raw").update({ thumbnail_url: res.url }).eq("reel_id", id);
    if (error) console.error(`raw update failed for ${id}: ${error.message}`);
  })));

  console.log(`datasets: runs=${slice.length}/${runs.length} reels=${known.size} uploaded=${counts.uploaded} existing=${counts.existing} failed=${counts.failed}`);
  if (counts.failed) console.error("thumbnail failures:", samples.join(" | "));
  return json({ success: true, mode: "datasets", runs_total: runs.length, runs_processed: slice.length, reels: known.size, ...counts, samples });
}

async function referenced(supabase: any, body: any) {
  const fetchDate: string = body?.fetch_date ?? new Date().toISOString().slice(0, 10);
  // One country + period at a time keeps each read on the lookup index.
  const rows: any[] = [];
  for (const country of ["US", "TR"]) {
    for (const period of [7, 14, 30]) {
      const { data, error } = await supabase
        .from("platform_trends").select("id, related_videos")
        .eq("country_code", country).eq("period", period)
        .eq("platform", "instagram").eq("fetch_date", fetchDate).not("related_videos", "is", null);
      if (error) throw new Error(`DB error (${country} p${period}): ${error.message}`);
      rows.push(...(data ?? []));
    }
  }
  if (rows.length === 0) return json({ success: true, mode: "referenced", fetch_date: fetchDate, message: "no instagram rows for that date" });

  const reels = new Map<string, string | null>(); // reel id -> shortcode
  for (const r of rows ?? []) {
    for (const it of Array.isArray(r.related_videos) ? r.related_videos : []) {
      const id = reelIdOf(it);
      if (id) reels.set(id, extractCode(it?.url ?? ""));
    }
  }

  const ok = new Set<string>();
  const counts = { referenced: reels.size, already_ok: 0, fixed: 0, still_missing: 0 };
  const mediaStatuses: Record<string, number> = {};
  const limit = createLimiter(3);
  await Promise.all([...reels].map(([id, code]) => limit(async () => {
    if (await thumbExists("instagram", id)) { counts.already_ok++; ok.add(id); return; }
    const res = code
      ? await saveThumbnail(supabase, "instagram", id, `https://www.instagram.com/p/${code}/media/?size=l`)
      : { url: null, status: "failed" as const, reason: "no shortcode" };
    const key = res.url ? "saved" : (res.reason ?? "failed");
    mediaStatuses[key] = (mediaStatuses[key] ?? 0) + 1;
    if (res.url) {
      counts.fixed++; ok.add(id);
      await supabase.from("instagram_reels_raw").update({ thumbnail_url: res.url }).eq("reel_id", id);
    } else counts.still_missing++;
  })));

  // Cards only keep a thumbnail whose file exists.
  let rowsUpdated = 0;
  for (const r of rows ?? []) {
    const rv = Array.isArray(r.related_videos) ? r.related_videos : [];
    let changed = false;
    const next = rv.map((it: any) => {
      const id = reelIdOf(it);
      const want = id && ok.has(id) ? thumbPublicUrl("instagram", id) : "";
      if (it?.thumbnail_url === want && it?.reel_id === id) return it;
      changed = true;
      return { ...it, thumbnail_url: want, reel_id: id };
    });
    if (!changed) continue;
    const { error: updErr } = await supabase.from("platform_trends").update({ related_videos: next }).eq("id", r.id);
    if (updErr) console.error(`update failed for id=${r.id}: ${updErr.message}`); else rowsUpdated++;
  }

  console.log(`referenced: ${JSON.stringify(counts)} media=${JSON.stringify(mediaStatuses)} rows_updated=${rowsUpdated}`);
  return json({ success: true, mode: "referenced", fetch_date: fetchDate, ...counts, media_endpoint: mediaStatuses, rows_updated: rowsUpdated });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    if (body?.mode === "datasets") {
      const token = Deno.env.get("APIFY_API_KEY") ?? Deno.env.get("APIFY_TOKEN");
      if (!token) throw new Error("APIFY_TOKEN not configured");
      return await fromDatasets(supabase, token, body);
    }
    return await referenced(supabase, body);
  } catch (error) {
    console.error("Error:", error);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
