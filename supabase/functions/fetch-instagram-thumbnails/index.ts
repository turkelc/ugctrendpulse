import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLIC_BASE = `${SUPABASE_URL}/storage/v1/object/public/thumbnails1/instagram`;

const MAX_TOPICS = 30;
const REELS_PER_TOPIC = 2;
const DELAY_MS = 3000;

function extractCode(url: string): string | null {
  const m = url?.match(/\/(?:reel|reels|p|tv)\/([^\/\?#]+)/);
  return m?.[1] ?? null;
}

function extractReelId(publicUrl: string): string | null {
  // Existing placeholder thumbnail_url like .../instagram/{reel_id}.jpg
  const m = publicUrl?.match(/\/instagram\/([^\/\?#]+)\.jpg/);
  return m?.[1] ?? null;
}

async function headExists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: "HEAD" });
    return r.ok;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get latest fetch_date for instagram
    const { data: latest } = await supabase
      .from("platform_trends")
      .select("fetch_date")
      .eq("platform", "instagram")
      .order("fetch_date", { ascending: false })
      .limit(1);
    const fetchDate = latest?.[0]?.fetch_date;
    if (!fetchDate) {
      return new Response(JSON.stringify({ success: true, message: "no instagram rows" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Pull only rows that still need work: latest fetch_date, ranked, capped.
    // Rows whose thumbnails already point at our storage bucket are excluded in SQL,
    // so we never scan/probe thousands of already-processed topics.
    const { data: rows, error } = await supabase
      .from("platform_trends")
      .select("id, related_videos")
      .eq("platform", "instagram")
      .eq("fetch_date", fetchDate)
      .not("related_videos", "is", null)
      .order("rank", { ascending: true })
      .limit(300);
    if (error) throw error;

    // Local (no-network) filter: a topic is a candidate only if one of the first
    // REELS_PER_TOPIC items is missing or not yet hosted on our storage bucket.
    const candidates: { id: string; related_videos: any[] }[] = [];
    for (const r of rows || []) {
      const rv = Array.isArray(r.related_videos) ? r.related_videos : [];
      if (rv.length === 0) continue;
      let missing = false;
      for (let i = 0; i < Math.min(REELS_PER_TOPIC, rv.length); i++) {
        const t = rv[i]?.thumbnail_url as string | undefined;
        if (!t || !t.startsWith(PUBLIC_BASE)) { missing = true; break; }
      }
      if (missing) candidates.push({ id: r.id, related_videos: rv });
      if (candidates.length >= MAX_TOPICS) break;
    }

    let uploaded = 0, failed = 0, updated = 0;
    const samples: string[] = [];

    for (const c of candidates) {
      let changed = false;
      const rv = c.related_videos.slice();
      for (let i = 0; i < Math.min(REELS_PER_TOPIC, rv.length); i++) {
        const item = rv[i];
        const code = extractCode(item?.url || "");
        if (!code) { failed++; continue; }
        const reelId = extractReelId(item?.thumbnail_url || "") || code;
        const storagePath = `instagram/${reelId}.jpg`;
        const publicUrl = `${PUBLIC_BASE}/${reelId}.jpg`;

        console.log(`processing id=${c.id} thumbnail_url=${item?.thumbnail_url} code=${code} publicUrl=${publicUrl}`);

        if (await headExists(publicUrl)) {
          if (rv[i].thumbnail_url !== publicUrl) {
            rv[i] = { ...rv[i], thumbnail_url: publicUrl };
            changed = true;
          }
          continue;
        }

        const src = `https://www.instagram.com/p/${code}/media/?size=m`;
        try {
          const resp = await fetch(src, { redirect: "follow" });
          if (!resp.ok) {
            failed++;
            if (samples.length < 5) samples.push(`HTTP ${resp.status} ${src}`);
          } else {
            const buf = new Uint8Array(await resp.arrayBuffer());
            if (buf.byteLength === 0) {
              failed++;
              if (samples.length < 5) samples.push(`EMPTY ${src}`);
            } else {
              const { error: upErr } = await supabase.storage
                .from("thumbnails1")
                .upload(storagePath, buf, { contentType: "image/jpeg", upsert: true });
              if (upErr) {
                failed++;
                if (samples.length < 5) samples.push(`STORAGE ${upErr.message}`);
              } else {
                uploaded++;
                if (rv[i].thumbnail_url !== publicUrl) {
                  rv[i] = { ...rv[i], thumbnail_url: publicUrl };
                  changed = true;
                }
              }
            }
          }
        } catch (e) {
          failed++;
          if (samples.length < 5) samples.push(`THROW ${(e as Error).message}`);
        }
        await sleep(DELAY_MS);
      }
      if (changed) {
        const { error: updErr } = await supabase
          .from("platform_trends")
          .update({ related_videos: rv })
          .eq("id", c.id);
        if (updErr) {
          console.error(`update failed for id=${c.id}: ${updErr.message}`);
        } else {
          updated++;
        }
      }
    }

    console.log(`thumbs: topics=${candidates.length} uploaded=${uploaded} failed=${failed} updated=${updated}`);
    for (const s of samples) console.log(`sample: ${s}`);

    return new Response(
      JSON.stringify({ success: true, topics: candidates.length, uploaded, failed, updated, samples }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});