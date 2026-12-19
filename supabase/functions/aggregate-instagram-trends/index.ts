import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { cleanTopicName } from "../_shared/topic-name.ts";
import { isStoredThumb } from "../_shared/thumbnails.ts";
import { inReelWindow } from "../_shared/reel-window.ts";
import { growthRatio, MIN_GROWTH } from "../_shared/instagram-growth.ts";
import { computeRelatedTags } from "../_shared/related-tags.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Instagram usernames whose reels are excluded from all trend calculations.
const USERNAME_BLACKLIST = new Set<string>([
  "salihyolusever",
]);

const BLACKLIST = new Set([
  "fyp", "foryou", "foryoupage", "viral", "trending", "reels", "explore",
  "repost", "follow", "like", "video", "instagram", "kesfet", "sonrepost",
  "instagramreels", "tiktokviral", "fypシ", "goviral", "share", "comment",
  "fy", "fypage", "parati", "paravoce",
  "love", "cute", "edit", "memes",
  "beauty", "education", "movie", "movies", "filmes", "films",
  // Additional spam / generic discovery tags
  "kesfet", "kesffet", "kesfetteyiz", "kesfetteyim",
  "reklam", "isbirligi", "sponsorlu", "tanitim",
  "duet", "stitch", "trend", "viralvideo",
  // Input keywords used to seed discovery — exclude so only newly discovered hashtags surface
  "fashion", "ootd", "streetwear", "moda", "kombin", "sokakmodasi",
  "skincare", "makeup", "grwm", "ciltbakimi", "makyaj", "guzellik",
  "pets", "dogs", "cats", "kedi", "kopek", "evcilhayvan",
  "gaming", "minecraft", "fortnite", "oyun", "mobiloyun", "yayinci",
  "netflix", "celebrity", "drama", "dizi", "sinema", "magazin",
  "food", "recipe", "cooking", "yemek", "tarif", "kahve",
  "music", "newmusic", "concert", "muzik", "sarki", "konser",
  "travel", "vacation", "adventure", "seyahat", "tatil", "gezi",
  "sports", "football", "basketball", "fitness", "gym", "nba", "spor", "futbol",
  "cars", "supercars", "motorcycle", "araba", "otomobil", "motorsiklet",
  "study", "didyouknow", "college", "school", "egitim", "bilgi", "okul",
  "diy", "interiordesign", "satisfying", "kendinyap", "evdekorasyon", "dekorasyon",
  "vlog", "aesthetic", "motivation", "gunluk", "yasam", "ilham",
  "tech", "ai", "science", "startup", "teknoloji", "yapayzeka", "girisim", "bilim",
  // Too-generic discovery topics
  "fenomen", "gundem", "soccer", "football", "home", "film",
  // Generic/discovery spam
  "explorepage", "trendingreels", "reel", "shorts",
  "funny", "relatable", "content", "lifestyle",
  "mindset", "inspiration", "comedy", "motivation",
  "trendingreel", "kaluputics",
  "instagood", "reelitfeelit", "humor", "meme", "memes",
  "gamer", "business", "cinema", "animals", "style", "nature", "cats_of_instagram",
  // TR generic discovery
  "pratik", "ogren", "sendeyap", "ozel", "haber", "akim", "motivasyon", "turkey",
  "futebol",
  // TR cities (81 il) — drop as topic noise
  "adana","adiyaman","afyonkarahisar","agri","aksaray","amasya","ankara","antalya",
  "ardahan","artvin","aydin","balikesir","bartin","batman","bayburt","bilecik",
  "bingol","bitlis","bolu","burdur","bursa","canakkale","cankiri","corum",
  "denizli","diyarbakir","duzce","edirne","elazig","erzincan","erzurum","eskisehir",
  "gaziantep","giresun","gumushane","hakkari","hatay","igdir","isparta","istanbul",
  "izmir","kahramanmaras","karabuk","karaman","kars","kastamonu","kayseri","kilis",
  "kirikkale","kirklareli","kirsehir","kocaeli","konya","kutahya","malatya","manisa",
  "mardin","mersin","mugla","mus","nevsehir","nigde","ordu","osmaniye",
  "rize","sakarya","samsun","sanliurfa","siirt","sinop","sirnak","sivas",
  "tekirdag","tokat","trabzon","tunceli","usak","van","yalova","yozgat","zonguldak",
  "futbol",
  // Pet/animal spam
  "petlovers", "catlover", "catlovers", "doglover", "doglovers",
  "animallover", "animallovers", "petsofinstagram", "dogsofinstagram", "catsofinstagram",
  // STEM / education spam
  "stem", "chemistry", "physics", "biology", "math", "mathematics",
  "asmr", "teacher", "teachers", "student", "students", "classroom",
  // TV/movie spam
  "thementalist", "mentalist",
]);

// Prefix-based blacklist — any tag (after diacritic folding) that startsWith any of
// these is dropped. Catches families like reelsinstagram, reklamdegil, viralvideo, etc.
const BLACKLIST_PREFIXES = [
  "kesfet",
  "kesvet",   // common misspelling of "keşfet" → catches keşvetbeniöneçıkar, keşvetteyiz, etc.
  "reklam",
  "sponsor",
  "isbirligi",
  "tanitim",
  "reels",
  "viral",
  "foryou",
  "trending",
];

function foldDiacritics(s: string): string {
  return s
    .replace(/ş/g, "s").replace(/ș/g, "s")
    .replace(/ı/g, "i").replace(/İ/g, "i").replace(/i̇/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Convert Instagram numeric media id (reel_id) to its public shortcode.
// Instagram's shortcode is base64url of the 64-bit media id.
const SHORTCODE_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function reelIdToShortcode(reelId: string | null | undefined): string | null {
  if (!reelId) return null;
  try {
    let n = BigInt(reelId);
    if (n <= 0n) return null;
    let code = "";
    while (n > 0n) {
      code = SHORTCODE_ALPHA[Number(n % 64n)] + code;
      n = n / 64n;
    }
    return code || null;
  } catch {
    return null;
  }
}

// US-only: only allow ASCII letters/digits/underscore. Rejects Cyrillic,
// Arabic, Hebrew, CJK, Devanagari, Thai, and any other non-Latin script.
function isAsciiLatin(s: string): boolean {
  return /^[a-z0-9_]+$/.test(s);
}

const PERIOD_CONFIG: Record<number, { minReels: number }> = {
  7: { minReels: 3 },
  14: { minReels: 3 },
  30: { minReels: 5 },
};

function normalizeTag(raw: any): string | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  if (s.startsWith("#")) s = s.slice(1);
  // Strip emojis & non letter/number/underscore symbols, then lowercase.
  // Keeps Latin/Turkish/other unicode letters and digits.
  s = cleanTopicName(s.replace(/[^\p{L}\p{N}_]+/gu, "")).toLowerCase();
  if (!s || BLACKLIST.has(s)) return null;
  // Minimum length filter — drop very short topics (i, ev, cat, etc.)
  if (s.length < 4) return null;
  // Reject tags where any character repeats 5+ times consecutively (e.g. fypppppp).
  if (/(.)\1{4,}/u.test(s)) return null;
  const folded = foldDiacritics(s);
  if (folded !== s && BLACKLIST.has(folded)) return null;
  for (const p of BLACKLIST_PREFIXES) {
    if (folded.startsWith(p)) return null;
  }
  return s;
}

function extractTags(hashtags: any, captionText: any): string[] {
  const tags = new Set<string>();
  if (Array.isArray(hashtags)) {
    for (const h of hashtags) {
      const t = normalizeTag(typeof h === "string" ? h : h?.name ?? h?.hashtag ?? h?.tag);
      if (t) tags.add(t);
    }
  }
  if (typeof captionText === "string") {
    const matches = captionText.match(/#[\p{L}\p{N}_]+/gu);
    if (matches) for (const m of matches) {
      const t = normalizeTag(m);
      if (t) tags.add(t);
    }
  }
  return [...tags];
}

// Reels whose post time falls in the last `days` days. The scrape time decides
// only for reels with no post time.
async function fetchReels(supabase: any, days: number) {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const all: any[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("instagram_reels_raw")
      .select("reel_id, query_lang, query_category, hashtags, caption_text, like_count, comment_count, video_url, username, thumbnail_url, taken_at, scraped_at")
      .or(`taken_at.gte."${since}",and(taken_at.is.null,scraped_at.gte."${since}")`)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const row of data) {
      if (!inReelWindow(row, days)) continue;
      const u = row?.username ? String(row.username).toLowerCase() : "";
      if (u && USERNAME_BLACKLIST.has(u)) continue;
      all.push(row);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

// Fetch raw reels scraped in a past window [scrapedFromDays, scrapedToDays] days ago.
// Used to compute last-month baseline hashtag frequencies for growth multiplier.
async function fetchReelsWindow(supabase: any, scrapedFromDays: number, scrapedToDays: number) {
  const scrapedFrom = new Date(Date.now() - scrapedToDays * 86400_000).toISOString();
  const scrapedTo = new Date(Date.now() - scrapedFromDays * 86400_000).toISOString();
  const all: any[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("instagram_reels_raw")
      .select("reel_id, query_lang, hashtags, caption_text, username")
      .gte("scraped_at", scrapedFrom)
      .lt("scraped_at", scrapedTo)
      .order("scraped_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const row of data) {
      const u = row?.username ? String(row.username).toLowerCase() : "";
      if (u && USERNAME_BLACKLIST.has(u)) continue;
      all.push(row);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

// Build per-lang tag -> unique reel_id count for a set of raw rows.
function buildLastMonthCounts(rawRows: any[]): Record<string, Map<string, number>> {
  const seen: Record<string, Map<string, Set<string>>> = { US: new Map(), TR: new Map() };
  for (const r of rawRows) {
    const lang = r.query_lang === "TR" ? "TR" : r.query_lang === "US" ? "US" : null;
    if (!lang || !r.reel_id) continue;
    const tags = extractTags(r.hashtags, r.caption_text);
    if (tags.length === 0) continue;
    const map = seen[lang];
    for (const tag of tags) {
      let ids = map.get(tag);
      if (!ids) { ids = new Set(); map.set(tag, ids); }
      ids.add(r.reel_id);
    }
  }
  const out: Record<string, Map<string, number>> = { US: new Map(), TR: new Map() };
  for (const lang of ["US", "TR"] as const) {
    for (const [tag, ids] of seen[lang]) out[lang].set(tag, ids.size);
  }
  return out;
}

async function aggregateForPeriod(supabase: any, period: number) {
  const cfg = PERIOD_CONFIG[period];
  const rawReels = await fetchReels(supabase, period);

  // Last-month baseline: reels scraped between 30 and 60 days ago.
  const lastMonthRaw = await fetchReelsWindow(supabase, 30, 60);
  const lastMonthCounts = buildLastMonthCounts(lastMonthRaw);

  // Deduplicate by reel_id — same reel can appear from multiple keyword fetches.
  const uniqueReels = new Map<string, any>();
  for (const r of rawReels) {
    if (!r.reel_id) continue;
    uniqueReels.set(r.reel_id, r);
  }
  const reels = [...uniqueReels.values()];
  console.log(`[period=${period}] rows_read=${rawReels.length} unique_reels=${reels.length} baseline_rows=${lastMonthRaw.length}`);

  // Per lang -> tag -> stats
  type Stat = {
    reelIds: Set<string>;
    likes: number;
    comments: number;
    catCounts: Record<string, number>;
    reels: Map<string, { reel_id: string; video_url: string | null; username: string | null; engagement: number; thumb: string; tags: string[] }>;
    usernames: Set<string>;
  };
  const byLang: Record<string, Map<string, Stat>> = { US: new Map(), TR: new Map() };

  // Iterate over ALL raw rows (not deduped) so catCounts tallies every seed-keyword
  // occurrence of a tag — e.g. "istanbul" shows up in both yemek (Food) and seyahat
  // (Travel) queries; the dominant category wins. Stats (plays/shares/reels) still
  // dedupe via reelIds.
  for (const r of rawReels) {
    const lang = r.query_lang === "TR" ? "TR" : r.query_lang === "US" ? "US" : null;
    if (!lang || !r.reel_id) continue;
    const tags = extractTags(r.hashtags, r.caption_text);
    if (tags.length === 0) continue;
    const likes = Number(r.like_count) || 0;
    const comments = Number(r.comment_count) || 0;
    const cat = r.query_category || "Uncategorized";
    const map = byLang[lang];
    for (const tag of tags) {
      let s = map.get(tag);
      if (!s) {
        s = { reelIds: new Set(), likes: 0, comments: 0, catCounts: {}, reels: new Map(), usernames: new Set() };
        map.set(tag, s);
      }
      // Always count category occurrence (even when reel is a duplicate from
      // another seed keyword) so dominant query_category wins.
      s.catCounts[cat] = (s.catCounts[cat] || 0) + 1;
      if (s.reelIds.has(r.reel_id)) continue;
      s.reelIds.add(r.reel_id);
      s.likes += likes;
      s.comments += comments;
      if (r.username) s.usernames.add(String(r.username).toLowerCase());
      s.reels.set(r.reel_id, {
        reel_id: r.reel_id,
        video_url: r.video_url ?? null,
        username: r.username ?? null,
        engagement: likes + comments,
        // Only thumbnails already saved in our storage count (set at scrape time).
        thumb: isStoredThumb(r.thumbnail_url) ? r.thumbnail_url : "",
        tags,
      });
    }
  }

  // Previous fetch_date per country to compute is_new.
  // If no prior instagram fetch exists at all for this period+country, every topic is_new=true.
  const todayIso = new Date().toISOString().slice(0, 10);
  const prevTopics: Record<string, Set<string>> = { US: new Set(), TR: new Set() };
  const hasPrev: Record<string, boolean> = { US: false, TR: false };
  for (const country of ["US", "TR"]) {
    const { data: prevDateRow } = await supabase
      .from("platform_trends")
      .select("fetch_date")
      .eq("platform", "instagram")
      .eq("country_code", country)
      .eq("period", period)
      .lt("fetch_date", todayIso)
      .order("fetch_date", { ascending: false })
      .limit(1);
    const prevDate = prevDateRow?.[0]?.fetch_date;
    if (!prevDate) continue;
    hasPrev[country] = true;
    const { data: prev } = await supabase
      .from("platform_trends")
      .select("topic")
      .eq("platform", "instagram")
      .eq("country_code", country)
      .eq("period", period)
      .eq("fetch_date", prevDate);
    for (const p of prev || []) prevTopics[country].add(p.topic);
  }

  const rows: any[] = [];
  const counts: Record<string, number> = { US: 0, TR: 0 };
  // How many hashtags are left after each filter step, per country.
  const funnel: Record<string, Record<string, number>> = {};

  for (const lang of ["US", "TR"] as const) {
    const country = lang;
    const entries: any[] = [];
    const f = { after_blacklist: byLang[lang].size, after_min_reels: 0, after_unique_authors: 0, after_latin_only: 0, after_growth: 0 };
    funnel[lang] = f;
    for (const [tag, s] of byLang[lang]) {
      const reelCount = s.reelIds.size;
      const baseMin = country === "US" ? 2 : cfg.minReels;
      const lowered = tag.toLowerCase();
      const minReels = (lowered.startsWith("kedi") || lowered.startsWith("cat")) ? Math.max(5, baseMin) : baseMin;
      if (reelCount < minReels) continue;
      f.after_min_reels++;
      // Author diversity: require at least 3 distinct usernames per topic.
      if (s.usernames.size < 3) continue;
      f.after_unique_authors++;
      // US: enforce ASCII-Latin only — drop Cyrillic, Arabic, CJK, etc.
      if (country === "US" && !isAsciiLatin(tag)) continue;
      f.after_latin_only++;
      const baseScore = Math.log10(reelCount + 1) * Math.log10(s.likes + s.comments + 1);
      // Growth multiplier: current reel count vs the last-month baseline scaled
      // to this list's window. Clamp to [0.5, 5.0] so evergreen ~1x, new up to 5x.
      const lastCount = lastMonthCounts[country].get(tag) || 0;
      const growthRaw = growthRatio(reelCount, lastCount, period);
      // Minimum growth multiplier filter applies to both US and TR.
      if (growthRaw < MIN_GROWTH) continue;
      f.after_growth++;
      const growth = Math.max(0.5, Math.min(5.0, growthRaw));
      const score = baseScore * growth;
      const topCat = Object.entries(s.catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "Uncategorized";
      // Pick top videos with author diversity: max 1 per username. If not enough
      // distinct authors exist, fall back to whatever's available.
      // Reels whose thumbnail is saved in storage come first, then by engagement.
      const sortedReels = [...s.reels.values()].sort(
        (a, b) => Number(Boolean(b.thumb)) - Number(Boolean(a.thumb)) || b.engagement - a.engagement,
      );
      const seenUsers = new Set<string>();
      const diverseTop: typeof sortedReels = [];
      for (const rl of sortedReels) {
        const u = (rl.username || "").toLowerCase();
        if (u && seenUsers.has(u)) continue;
        if (u) seenUsers.add(u);
        diverseTop.push(rl);
        if (diverseTop.length >= 3) break;
      }
      const topReels = diverseTop;
      const relatedVideos: any[] = [];
      for (const rl of topReels) {
        if (!rl.video_url) continue;
        const m = rl.video_url.match(/\/(?:reel|reels|p|tv)\/([^\/\?#]+)/);
        const code = m?.[1];
        if (!code) continue;
        relatedVideos.push({
          url: `https://www.instagram.com/reel/${code}/`,
          thumbnail_url: rl.thumb,
          username: rl.username || "",
          reel_id: rl.reel_id,
        });
      }
      const sourceUrl = relatedVideos[0]?.url ?? null;
      // Related hashtags: tags that share at least 2 of this topic's own reels.
      const relatedTags = computeRelatedTags(tag, [...s.reels.values()].map((rl) => ({ id: rl.reel_id, tags: rl.tags })));
      entries.push({ tag, reelCount, likes: s.likes, comments: s.comments, score, category: topCat, relatedVideos, relatedTags, sourceUrl });
    }
    entries.sort((a, b) => b.score - a.score);
    entries.forEach((e, idx) => {
      rows.push({
        platform: "instagram",
        country_code: country,
        period,
        fetch_date: todayIso,
        topic: e.tag,
        category: e.category,
        rank: idx + 1,
        video_count: e.reelCount,
        view_count: e.likes,
        engagement_count: e.comments,
        is_new: !hasPrev[country] || !prevTopics[country].has(e.tag),
        related_videos: e.relatedVideos,
        related_tags: e.relatedTags.length > 0 ? e.relatedTags : null,
        source_url: e.sourceUrl,
      });
    });
    counts[lang] = entries.length;
  }

  if (rows.length > 0) {
    // Clear today's rows for this period (per country) so removed topics don't persist.
    for (const country of ["US", "TR"]) {
      const { error: delErr } = await supabase
        .from("platform_trends")
        .delete()
        .eq("platform", "instagram")
        .eq("country_code", country)
        .eq("period", period)
        .eq("fetch_date", todayIso);
      if (delErr) throw delErr;
    }
    // Chunk upserts
    const chunk = 500;
    for (let i = 0; i < rows.length; i += chunk) {
      const { error } = await supabase
        .from("platform_trends")
        .upsert(rows.slice(i, i + chunk), {
          onConflict: "platform,country_code,topic,category,period,fetch_date",
        });
      if (error) throw error;
    }
  }

  console.log(`[period=${period}] reels=${reels.length} US topics=${counts.US} TR topics=${counts.TR} funnel=${JSON.stringify(funnel)}`);
  return { funnel, period, rows_read: rawReels.length, unique_reels: reels.length, topics_saved: rows.length, reels: reels.length, us_topics: counts.US, tr_topics: counts.TR };
}

serve(async (req) => {
  console.log("CANARY_VERSION_2026_07_10_diversity_fix_active");
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let body: any = {};
    try { body = await req.json(); } catch { /* */ }
    const singlePeriod = Number(body?.period);
    const periods: number[] = [7, 14, 30].includes(singlePeriod) ? [singlePeriod] : Array.isArray(body?.periods) && body.periods.length > 0
      ? body.periods.filter((p: any) => [7, 14, 30].includes(Number(p))).map(Number)
      : [7, 14, 30];

    // Auto-blacklist all seed keywords pulled from raw table so newly added
    // KEYWORDS in fetch-instagram-trends don't require manual blacklist edits.
    {
      const seen = new Set<string>();
      const pageSize = 1000;
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("instagram_reels_raw")
          .select("query_keyword")
          .not("query_keyword", "is", null)
          .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
        if (error) throw new Error(`seed keyword scan failed @${from}: ${error.message}`);
        if (!data || data.length === 0) break;
        for (const r of data) {
          if (r.query_keyword) seen.add(String(r.query_keyword).toLowerCase());
        }
        if (data.length < pageSize) break;
        from += pageSize;
        if (from > 50000) break;
      }
      for (const kw of seen) {
        const t = normalizeTag(kw);
        if (t) BLACKLIST.add(t);
      }
      console.log(`Auto-blacklisted ${seen.size} seed keywords`);
    }

    const results = [];
    console.log(`=== AGGREGATE INSTAGRAM periods=${periods.join(",")} ===`);
    for (const p of periods) results.push(await aggregateForPeriod(supabase, p));
    console.log("=== DONE ===", JSON.stringify(results));

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const msg = (error as any)?.message || String(error);
    console.error("aggregate-instagram-trends FAILED:", msg);
    return new Response(
      JSON.stringify({ success: false, error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});