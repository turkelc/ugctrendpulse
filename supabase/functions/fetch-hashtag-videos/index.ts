// Fills tiktok_trends.top_videos (the "Popular Videos" on TikTok cards).
// Each call handles one chunk of hashtags so a single Apify run stays under the
// cost cap and the call returns inside the 150s response limit; call it again
// (or with a higher `offset`) until `remaining` is 0.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createLimiter, isStoredThumb, saveThumbnail } from "../_shared/thumbnails.ts";
import { extractHashtags, normalizeHashtag } from "../_shared/related-tags.ts";
import { cleanTopicName } from "../_shared/topic-name.ts";
import { logApifyItemCapHit } from "../_shared/apify-cap.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ACTOR = "clockworks~tiktok-scraper";
const RESULTS_PER_HASHTAG = 3;
const MAX_RUN_USD = 0.25; // hard cost cap per Apify run
const USD_PER_RESULT = 0.003; // actor price per result on the current Apify plan
const MAX_ITEMS = Math.floor(MAX_RUN_USD / USD_PER_RESULT); // 83 results
const MAX_CHUNK = 25; // 25 hashtags x 3 results = 75 results, about $0.23
const RUN_BUDGET_MS = 110_000;
const PERIODS = [7, 14, 30, 90, 120];

const DESC_CHARS = 300;
const MAX_TAGS_PER_VIDEO = 30;

// Cut by whole characters: cutting an emoji in half makes the row unsaveable.
const videoText = (video: any) => [...String(video?.text || video?.desc || "")].slice(0, DESC_CHARS).join("");

/** Hashtags of one scraped video: the actor's own list plus the ones written in the caption. */
function videoHashtags(video: any): string[] {
  const out = new Set<string>();
  if (Array.isArray(video?.hashtags)) {
    for (const h of video.hashtags) {
      const t = normalizeHashtag(typeof h === "string" ? h : h?.name || h?.title || "");
      if (t) out.add(t);
    }
  }
  for (const t of extractHashtags(video?.text || video?.desc || "")) out.add(t);
  return [...out].slice(0, MAX_TAGS_PER_VIDEO);
}

const videoCoverUrl = (video: any): string =>
  video?.videoMeta?.coverUrl || video?.videoMeta?.originalCoverUrl || video?.covers?.default ||
  video?.covers?.origin || video?.cover || video?.video?.cover || video?.dynamicCover || video?.thumbnail || "";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function apify(path: string, token: string, init?: RequestInit): Promise<any> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`https://api.apify.com/v2/${path}${sep}token=${encodeURIComponent(token)}`, init);
  if (!res.ok) {
    const text = await res.text();
    console.error(`Apify error ${res.status} on ${path.split("?")[0]}: ${text.slice(0, 500)}`);
    throw new Error(`Apify error ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

/**
 * Fills in what older saved videos lack (full caption, hashtags, a missing
 * cover) from the datasets of earlier Apify runs. Starts no Apify run, so it
 * costs nothing; videos whose dataset is gone stay as they are.
 */
async function rehydrate(supabase: any, token: string, fetchDate: string, maxRuns: number) {
  const started = Date.now();
  const runs = (await apify(`acts/${ACTOR}/runs?desc=1&limit=${Math.min(200, Math.max(1, maxRuns))}`, token)).data?.items ?? [];
  const byId = new Map<string, { desc: string; hashtags: string[]; cover: string }>();
  let datasetsRead = 0, datasetsFailed = 0;
  const limitRuns = createLimiter(6);
  await Promise.all(runs.map((r: any) => limitRuns(async () => {
    if (!r?.defaultDatasetId || Date.now() - started > 60_000) return;
    try {
      const items = await apify(`datasets/${r.defaultDatasetId}/items?clean=1&fields=id,text,hashtags,videoMeta,webVideoUrl`, token);
      datasetsRead++;
      for (const it of Array.isArray(items) ? items : []) {
        const id = String(it?.id || (it?.webVideoUrl || "").split("/").pop() || "");
        if (!id || byId.has(id)) continue; // runs are newest first
        byId.set(id, { desc: videoText(it), hashtags: videoHashtags(it), cover: videoCoverUrl(it) });
      }
    } catch {
      datasetsFailed++;
    }
  })));

  const rows: { id: string; top_videos: any[] }[] = [];
  for (const period of PERIODS) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("tiktok_trends").select("id, top_videos")
        .eq("period", period).eq("fetch_date", fetchDate).not("top_videos", "is", null)
        .order("id", { ascending: true }).range(from, from + 999);
      if (error) throw new Error(`DB error (rehydrate rows p${period}): ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
  }

  const stats = { videos: 0, matched: 0, hashtags_added: 0, covers_missing: 0, covers_saved: 0, covers_failed: 0, rows_updated: 0, update_errors: 0 };
  const coverCache = new Map<string, Promise<string>>();
  const saveCover = (id: string, src: string) => {
    if (!coverCache.has(id)) {
      coverCache.set(id, saveThumbnail(supabase, "tiktok", id, src).then((res) => {
        if (res.url) stats.covers_saved++; else stats.covers_failed++;
        return res.url ?? "";
      }));
    }
    return coverCache.get(id)!;
  };
  const limit = createLimiter(8);
  await Promise.all(rows.map((row) => limit(async () => {
    if (!Array.isArray(row.top_videos) || row.top_videos.length === 0 || Date.now() - started > 125_000) return;
    let changed = false;
    const next: any[] = [];
    for (const v of row.top_videos) {
      stats.videos++;
      const id = String(v?.id || "");
      const src = byId.get(id);
      const out = { ...v };
      if (src) {
        stats.matched++;
        if (!Array.isArray(v.hashtags)) { out.hashtags = src.hashtags; stats.hashtags_added++; changed = true; }
        if (src.desc.length > String(v.desc ?? "").length) { out.desc = src.desc; changed = true; }
      } else if (!Array.isArray(v.hashtags)) {
        // No dataset left: keep what the saved (shortened) caption still shows.
        out.hashtags = extractHashtags(v.desc);
        changed = true;
      }
      if (!isStoredThumb(v.cover)) {
        stats.covers_missing++;
        const url = /^\d+$/.test(id) ? await saveCover(id, src?.cover ?? "") : "";
        if (url) { out.cover = url; changed = true; }
      }
      next.push(out);
    }
    if (!changed) return;
    const { error } = await supabase.from("tiktok_trends").update({ top_videos: next }).eq("id", row.id);
    if (error) { stats.update_errors++; console.error(`rehydrate update failed for ${row.id}: ${error.message}`); }
    else stats.rows_updated++;
  })));

  const summary = { success: true, mode: "rehydrate", fetch_date: fetchDate, runs: runs.length, datasets_read: datasetsRead, datasets_failed: datasetsFailed, dataset_videos: byId.size, rows: rows.length, ...stats, seconds: Math.round((Date.now() - started) / 1000) };
  console.log("rehydrate done", JSON.stringify(summary));
  return summary;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const APIFY_TOKEN = Deno.env.get("APIFY_TOKEN");
    if (!APIFY_TOKEN) throw new Error("APIFY_TOKEN not configured");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const body = await req.json().catch(() => ({}));
    const chunkSize = Math.min(MAX_CHUNK, Math.max(1, Number(body.max_hashtags) || MAX_CHUNK));
    const offset = Math.max(0, Number(body.offset) || 0);

    let fetchDate: string | undefined = body.fetch_date;
    if (!fetchDate) {
      const { data: latest, error } = await supabase
        .from("tiktok_trends").select("fetch_date").eq("period", 7).order("fetch_date", { ascending: false }).limit(1);
      if (error) throw new Error(`DB error: ${error.message}`);
      fetchDate = latest?.[0]?.fetch_date;
    }
    if (!fetchDate) return json({ success: true, message: "no tiktok rows", remaining: 0 });

    if (body.rehydrate === true) return json(await rehydrate(supabase, APIFY_TOKEN, fetchDate, Number(body.runs) || 60));

    // Every row of that date (both countries, all periods) still without videos.
    const rows: { id: string; hashtag: string; rank: number | null }[] = [];
    // Read one period at a time so each query uses the (period, fetch_date, id) index.
    for (const period of PERIODS) {
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("tiktok_trends").select("id, hashtag, rank")
          .eq("period", period).eq("fetch_date", fetchDate).is("top_videos", null)
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) throw new Error(`DB error (rows p${period}): ${error.message}`);
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
    }
    rows.sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999) || a.id.localeCompare(b.id));
    if (rows.length === 0) {
      console.log(`${fetchDate}: nothing to do`);
      return json({ success: true, fetch_date: fetchDate, rows_missing: 0, remaining: 0 });
    }

    const idsByTag = new Map<string, string[]>();
    const originals = new Map<string, Set<string>>();
    for (const r of rows) {
      const key = cleanTopicName(r.hashtag.toLowerCase());
      if (!idsByTag.has(key)) { idsByTag.set(key, []); originals.set(key, new Set()); }
      idsByTag.get(key)!.push(r.id);
      originals.get(key)!.add(r.hashtag);
    }
    const tags = [...idsByTag.keys()]; // ordered by best rank

    const setVideos = async (tag: string, vids: any[]) => {
      const { error } = await supabase.from("tiktok_trends").update({ top_videos: vids }).in("id", idsByTag.get(tag)!);
      if (error) console.error(`update failed for #${tag}: ${error.message}`);
      return !error;
    };

    // Step 1: reuse videos saved for the same hashtag on an earlier day.
    const reused = new Map<string, any[]>();
    for (let i = 0; i < tags.length; i += 20) {
      const names = tags.slice(i, i + 20).flatMap((t) => [...originals.get(t)!]);
      const { data, error } = await supabase
        .from("tiktok_trends").select("hashtag, top_videos")
        .in("hashtag", names).not("top_videos", "is", null)
        .order("fetch_date", { ascending: false }).order("id", { ascending: true })
        .limit(1000);
      if (error) throw new Error(`DB error (history): ${error.message}`);
      for (const p of data ?? []) {
        const key = cleanTopicName(p.hashtag.toLowerCase());
        if (!reused.has(key) && Array.isArray(p.top_videos) && p.top_videos.length > 0) reused.set(key, p.top_videos);
      }
    }
    let reusedCount = 0;
    for (const [tag, vids] of reused) if (await setVideos(tag, vids)) reusedCount++;

    // Step 2: one chunk of the rest goes to Apify.
    const pending = tags.filter((t) => !reused.has(t));
    const chunk = pending.slice(offset * chunkSize, (offset + 1) * chunkSize);
    console.log(`${fetchDate}: rows=${rows.length} hashtags=${tags.length} reused=${reusedCount} pending=${pending.length} chunk=${chunk.length} (offset ${offset})`);

    if (chunk.length === 0) {
      return json({ success: true, fetch_date: fetchDate, rows_missing: rows.length, hashtags: tags.length, reused: reusedCount, requested: 0, remaining: pending.length });
    }

    const started = Date.now();
    const runMaxItems = Math.min(MAX_ITEMS, chunk.length * RESULTS_PER_HASHTAG);
    const run = (await apify(
      // The actor rejects a charge cap below $0.50, so the cost is capped by item count instead.
      `acts/${ACTOR}/runs?maxItems=${runMaxItems}`,
      APIFY_TOKEN,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hashtags: chunk,
          resultsPerPage: RESULTS_PER_HASHTAG,
          proxyCountryCode: "None",
          shouldDownloadCovers: false,
          shouldDownloadVideos: false,
          shouldDownloadSubtitles: false,
        }),
      },
    )).data;

    let status: string = run.status;
    while (["READY", "RUNNING"].includes(status) && Date.now() - started < RUN_BUDGET_MS) {
      const wait = Math.max(1, Math.min(30, Math.floor((RUN_BUDGET_MS - (Date.now() - started)) / 1000)));
      status = (await apify(`actor-runs/${run.id}?waitForFinish=${wait}`, APIFY_TOKEN)).data.status;
    }
    if (["READY", "RUNNING"].includes(status)) {
      console.error(`Apify run ${run.id} still ${status} after ${RUN_BUDGET_MS / 1000}s — aborting and keeping what it found`);
      await apify(`actor-runs/${run.id}/abort`, APIFY_TOKEN, { method: "POST" }).catch(() => {});
      status = "ABORTED";
    } else if (status !== "SUCCEEDED") {
      console.error(`Apify run ${run.id} ended with status ${status}`);
    }

    const videos = await apify(`datasets/${run.defaultDatasetId}/items?clean=1`, APIFY_TOKEN);
    if (!Array.isArray(videos) || videos.length === 0) {
      console.error(`Apify run ${run.id} (${status}) returned no videos for ${chunk.length} hashtags`);
      throw new Error(`Apify returned no videos (run ${run.id}, status ${status}, ${chunk.length} hashtags requested)`);
    }
    logApifyItemCapHit(`fetch-hashtag-videos run ${run.id}`, videos.length, runMaxItems);

    // Group videos by hashtag.
    const wanted = new Set(chunk);
    const byTag: Record<string, any[]> = {};
    for (const video of videos) {
      if (video?.error || !(video?.id || video?.webVideoUrl)) continue;
      const found = new Set<string>();
      if (Array.isArray(video.hashtags)) {
        for (const h of video.hashtags) {
          const name = typeof h === "string" ? h : h?.name || h?.title || "";
          if (name) found.add(cleanTopicName(name.toLowerCase()));
        }
      }
      for (const m of String(video.text || video.desc || "").match(/#([\p{L}\p{N}_]+)/gu) ?? []) found.add(cleanTopicName(m.toLowerCase()));
      if (video.searchHashtag?.name) found.add(cleanTopicName(String(video.searchHashtag.name).toLowerCase()));

      for (const tag of found) {
        if (!wanted.has(tag)) continue;
        const list = (byTag[tag] ??= []);
        if (list.length >= RESULTS_PER_HASHTAG) continue;
        const id = String(video.id || video.videoId || (video.webVideoUrl || video.url || "").split("/").pop());
        if (list.some((v) => v.id === id)) continue;
        list.push({
          id,
          url: video.webVideoUrl || video.url || "",
          desc: videoText(video),
          hashtags: videoHashtags(video),
          cover: "",
          _cover: videoCoverUrl(video),
          author: video.authorMeta?.name || video.author?.uniqueId || video.authorName || "",
          plays: video.playCount || video.plays || 0,
          likes: video.diggCount || video.likes || 0,
        });
      }
    }

    // TikTok cover links are signed and expire, so covers are copied to storage;
    // `cover` is only set once the file is there.
    const covers = { uploaded: 0, existing: 0, failed: 0 };
    const coverSamples: string[] = [];
    const limit = createLimiter(5);
    await Promise.all(Object.values(byTag).flat().map((v) => limit(async () => {
      const src = v._cover;
      delete v._cover;
      const res = await saveThumbnail(supabase, "tiktok", v.id, src);
      v.cover = res.url ?? "";
      if (res.status === "uploaded") covers.uploaded++;
      else if (res.status === "exists") covers.existing++;
      else { covers.failed++; if (coverSamples.length < 5) coverSamples.push(`${v.id}: ${res.reason}`); }
    })));
    if (covers.failed) console.error(`cover failures (${covers.failed}):`, coverSamples.join(" | "));

    let withVideos = 0, withoutVideos = 0, updateErrors = 0;
    for (const tag of chunk) {
      const vids = byTag[tag] ?? [];
      if (vids.length > 0) {
        withVideos++;
        if (!(await setVideos(tag, vids))) updateErrors++;
      } else {
        withoutVideos++;
        // A finished run that found nothing marks the hashtag as checked, so it is not requested again today.
        if (status === "SUCCEEDED" && !(await setVideos(tag, []))) updateErrors++;
      }
    }

    const remaining = Math.max(0, pending.length - chunk.length);
    console.log(`${fetchDate}: run=${run.id} status=${status} videos=${videos.length} with_videos=${withVideos} without=${withoutVideos} covers=${JSON.stringify(covers)} remaining=${remaining} ${Math.round((Date.now() - started) / 1000)}s`);

    return json({
      success: true,
      fetch_date: fetchDate,
      rows_missing: rows.length,
      hashtags: tags.length,
      reused: reusedCount,
      requested: chunk.length,
      apify_run_id: run.id,
      apify_status: status,
      videos: videos.length,
      hashtags_with_videos: withVideos,
      hashtags_without_videos: withoutVideos,
      covers,
      cover_failure_samples: coverSamples.length ? coverSamples : undefined,
      update_errors: updateErrors,
      remaining,
    });
  } catch (error) {
    console.error("Error:", error);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
