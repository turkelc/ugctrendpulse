import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TR_CHAR_MAP: Record<string, string> = { ö: "o", ü: "u", ş: "s", ğ: "g", ı: "i", ç: "c", İ: "i" };
const stripTurkish = (s: string) => s.replace(/[öüşğıçİ]/g, (ch) => TR_CHAR_MAP[ch] ?? ch);

const normalizeKeyword = (value: string) =>
  stripTurkish(
    value
      .toLocaleLowerCase("tr-TR")
      .trim()
      .replace(/^#/, "")
      .replace(/\s+/g, " "),
  );

const IG_KEYWORD_BLACKLIST = new Set([
  "skincare", "makeup", "beauty", "skincareroutine", "glowup", "selfcare", "nailart", "hairstyle", "grwm", "cosmetics",
  "pets", "dogsofinstagram", "catsofinstagram", "puppy", "kitten", "doglife", "catlife", "petcare", "wildlife", "animals", "dogs", "cats",
  "gaming", "roblox", "minecraft", "valorant", "fortnite", "playstation", "xbox", "gta", "pokemon", "esports", "streamer", "videogames", "gameplay",
  "celebrity", "popculture", "netflix", "tvshow", "series", "movies", "trailer", "reaction", "fandom", "drama", "streaming", "watchlist", "filmtavsiyesi",
  "food", "foodie", "recipe", "cooking", "baking", "healthyfood", "vegan", "foodphotography", "homecooking", "foodtok", "yummy", "restaurant", "cafe", "coffee", "datespot", "tatli", "tatlı",
  "newmusic", "music", "pop", "rnb", "edm", "rap", "spotify", "song", "livemusic", "beats", "artist", "concert", "muzik", "müzik",
  "travel", "wanderlust", "explore", "adventure", "vacation", "travelphotography", "backpacking", "cityguide", "roadtrip", "hiddengems", "holiday", "tourist", "trip", "turkiye", "türkiye",
  "sports", "football", "basketball", "soccer", "nba", "fitness", "running", "gym", "workout", "athlete", "gymmotivation", "weightloss",
  "study", "lifehacks", "didyouknow", "history", "howto", "tips", "language", "studytok", "learnontiktok", "school", "schooltok", "college",
  "diy", "tutorial", "homedesign", "interiordesign", "crafts", "homemade", "satisfying",
  "vlog", "dayinmylife", "storytime", "aesthetic", "family", "motivation", "mindset", "selflove", "inspiration", "contentcreator", "influencer", "lifeupdate", "mizah", "komik",
  "science", "tech", "ai", "space", "innovation", "gadgets", "coding", "programming", "robotics", "future", "startup", "engineering", "data", "yazilim", "yazılım", "muhendislik", "mühendislik", "bilisim",
  "ad", "ads", "notanad", "noad", "partnership",
  "fashion", "ootd", "outfit", "streetwear", "style", "lookbook", "sneakers", "accessories", "menswear", "womenswear", "outfitinspo",
  "moda", "kombin", "sokakmodasi", "sporayakkabi", "stil", "tarz", "giyim", "aksesuar", "hazirlan", "kadinmodasi", "gununkombini", "stilonerisi",
  "ciltbakimi", "makyaj", "guzellik", "oje", "manikur", "sacbakimi", "kozmetik", "sacmodeli", "bakim",
  "kopek", "köpek", "kedi", "evcilhayvan", "yavrukopek", "yavrukedi", "hayvansevgisi", "patidostu",
  "oyun", "mobiloyun", "valorantturkish", "yayinci", "konsol",
  "turkdizileri", "turkdizi", "dizi", "film", "filmonerisi", "dizionerisi", "kanald", "nowtv", "magazin", "tiyatro", "sinema", "oyuncu",
  "yemek", "yemektarifleri", "tarif", "kahve", "kahvalti", "nepisirsem", "vejetaryen", "sagliklibeslenme",
  "turkcemuzik", "sarki", "şarkı", "turkcerap", "canlimuzik", "konser", "sanatci", "sarkici", "yenisarki",
  "seyahat", "gezi", "tatil", "gezgin", "gezilecekyerler", "gezirehberi", "rotalar", "yolculuk", "tur", "doga", "doğa",
  "spor", "futbolcu", "superlig", "süperlig", "basketbol", "motivasyon", "kosu", "koşu", "antrenman", "sporsalonu", "sporcu", "zayiflama", "diyet", "saglikliyasam", "sağlıklıyaşam", "vucutgelistirme",
  "araba", "otomobil", "motorsiklet", "surucu", "sürücü", "modifiye", "elektrikliaraba", "kamyon", "trafik",
  "egitim", "eğitim", "ogrenci", "öğrenci", "ders", "bilgi", "tarih", "okul", "universite", "üniversite", "sinav", "sınav", "kutuphane", "kütüphane",
  "kendinyap", "elisi", "elişi", "evdekorasyon", "pratik", "dekorasyon", "tasarim", "tasarım", "pratikbilgiler",
  "gunluk", "günlük", "yasam", "yaşam", "ilham", "aile", "hikaye", "hikâye",
  "teknoloji", "yapayzeka", "bilim", "uzay", "inovasyon", "girisim", "girişim", "robot", "kodlama",
  "reklam", "reklamdegil", "isbirligi", "işbirliği", "sponsorlu", "tanitim", "tanıtım",
  "game", "movie", "cat", "dog", "video", "photo", "post", "like", "follow", "share", "comment",
  "reels", "reel", "instagram", "tiktok", "shorts", "fyp", "viral", "trending", "foryoupage",
  "instagood", "explorepage", "keşfet", "keşfetteyiz", "kesfet", "kesfetteyiz", "funny", "viralvideos",
  "benionecikar", "beniöneçıkar",
].map(normalizeKeyword));

const MAX_REELS_PER_KEYWORD = 6;

const ALLOWED_CATEGORIES = [
  "Gaming", "Food & Beverage", "Beauty & Personal Care", "Entertainment",
  "News & Politics", "Music", "Pets & Animals", "Travel & Events", "Sports",
  "Autos & Vehicles", "Comedy", "Education", "How-to & Style", "People & Blogs",
  "Science & Technology", "Apparel & Accessories",
];

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

async function classifyCategoryWithClaude(topic: string): Promise<string | null> {
  if (!ANTHROPIC_API_KEY) return null;
  try {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 150,
        messages: [{
          role: "user",
          content: `What is the most appropriate category for the trending hashtag "#${topic}"? Choose exactly one from this list: Gaming, Food & Beverage, Beauty & Personal Care, Entertainment, News & Politics, Music, Pets & Animals, Travel & Events, Sports, Autos & Vehicles, Comedy, Education, How-to & Style, People & Blogs, Science & Technology, Apparel & Accessories\n\nConsider: if the topic relates to a news event, disaster, accident, city name trending due to an incident, or breaking news — always return 'News & Politics'.\n\nAnswer with only the category name, nothing else.`,
        }],
      }),
    });
    if (!resp.ok) {
      console.error(`Claude category classify ${topic}: ${resp.status}`);
      return null;
    }
    const data = await resp.json();
    const block = (data.content || []).find((b: any) => b.type === "text");
    const raw = (block?.text || "").trim();
    const match = ALLOWED_CATEGORIES.find((c) => raw.toLowerCase().includes(c.toLowerCase()));
    return match || null;
  } catch (e) {
    console.error(`Claude category classify error ${topic}:`, e);
    return null;
  }
}

async function resolveCategory(
  supabase: any,
  topic: string,
  defaultCategory: string | null,
  cache: Map<string, string>,
): Promise<string | null> {
  if (defaultCategory && defaultCategory !== "Entertainment" && defaultCategory !== "General") {
    return defaultCategory;
  }
  const key = (topic || "").toLowerCase();
  if (!key) return defaultCategory;
  if (cache.has(key)) return cache.get(key)!;

  const { data: cached } = await supabase
    .from("topic_categories")
    .select("category")
    .eq("topic", key)
    .maybeSingle();
  if (cached?.category) {
    cache.set(key, cached.category);
    return cached.category;
  }

  const aiCat = await classifyCategoryWithClaude(topic);
  if (!aiCat) {
    if (defaultCategory) cache.set(key, defaultCategory);
    return defaultCategory;
  }
  cache.set(key, aiCat);
  await supabase
    .from("topic_categories")
    .upsert({ topic: key, category: aiCat, source: "claude" }, { onConflict: "topic" });
  return aiCat;
}

/**
 * Build a lookup: normalized_keyword+country → top reels (sorted by view_count desc).
 * Uses reels from the given date range.
 */
async function buildReelLookup(
  supabase: any,
  sinceDate: string,
  targetDate: string,
): Promise<Map<string, { url: string; thumbnail_url: string; view_count: number; username: string }[]>> {
  const lookup = new Map<string, { url: string; thumbnail_url: string; view_count: number; username: string }[]>();
  let from = 0;
  const PAGE = 1000;

  while (true) {
    const { data, error } = await supabase
      .from("instagram_reels")
      .select("post_url, image_url, view_count, hashtags, country, username")
      .not("post_url", "is", null)
      .not("hashtags", "is", null)
      .gte("scraped_at", `${sinceDate}T00:00:00`)
      .lte("scraped_at", `${targetDate}T23:59:59.999999`)
      .range(from, from + PAGE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;

    for (const reel of data) {
      const hashtags: string[] | null = reel.hashtags;
      if (!hashtags || hashtags.length === 0 || !reel.post_url) continue;
      const views = Number(reel.view_count) || 0;
      const country = reel.country || "US";
      const entry = { url: reel.post_url, thumbnail_url: reel.image_url || "", view_count: views, username: reel.username || "" };

      for (const raw of hashtags) {
        const nk = normalizeKeyword(raw);
        if (!nk) continue;
        const key = `${nk}||${country}`;
        let list = lookup.get(key);
        if (!list) {
          list = [];
          lookup.set(key, list);
        }
        if (list.length < MAX_REELS_PER_KEYWORD) {
          list.push(entry);
          list.sort((a, b) => b.view_count - a.view_count);
        } else if (views > list[list.length - 1].view_count) {
          list[list.length - 1] = entry;
          list.sort((a, b) => b.view_count - a.view_count);
        }
      }
    }

    if (data.length < PAGE) break;
    from += PAGE;
  }

  return lookup;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    let targetDate: string;
    let period: number;
    try {
      const body = await req.json();
      targetDate = body?.target_date || new Date().toISOString().slice(0, 10);
      period = body?.period ? parseInt(body.period, 10) : 7;
    } catch {
      targetDate = new Date().toISOString().slice(0, 10);
      period = 7;
    }
    if (![7, 14, 30].includes(period)) period = 7;

    // Calculate the start date for the period
    const sinceDate = new Date(targetDate);
    sinceDate.setDate(sinceDate.getDate() - period);
    const sinceDateStr = sinceDate.toISOString().split("T")[0];

    console.log(`=== INSTAGRAM TO PLATFORM TRENDS: ${targetDate} period=${period} since=${sinceDateStr} ===`);

    // Step 1: Build reel lookup from instagram_reels for the period range
    const reelLookup = await buildReelLookup(supabase, sinceDateStr, targetDate);
    console.log(`Reel lookup built: ${reelLookup.size} keyword+country combos`);

    // Step 2: Fetch instagram_trends for the date range (sinceDateStr to targetDate)
    let allTrends: any[] = [];
    let from = 0;
    const PAGE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("instagram_trends")
        .select("keyword, category, country, score, total_views, reel_count, example_post_url, example_image_url, scraped_date, related_tags")
        .gte("scraped_date", sinceDateStr)
        .lte("scraped_date", targetDate)
        .range(from, from + PAGE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      allTrends = allTrends.concat(data);
      if (data.length < PAGE) break;
      from += PAGE;
    }

    console.log(`Fetched ${allTrends.length} instagram_trends rows for ${sinceDateStr} to ${targetDate}`);

    // Step 3: Filter blacklisted keywords
    const beforeFilter = allTrends.length;
    allTrends = allTrends.filter((row: any) => {
      const kw = normalizeKeyword(row.keyword || "");
      return Boolean(kw) && !IG_KEYWORD_BLACKLIST.has(kw);
    });
    console.log(`Filtered ${beforeFilter - allTrends.length} blacklisted keywords, ${allTrends.length} remaining`);

    if (allTrends.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No data for this period", date: targetDate, period }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Step 4: Aggregate across days — merge by keyword+category+country (sum reel_count, total_views, recalc score)
    // Also merge related_tags across days (union, then pick top 10 by frequency)
    const mergeMap = new Map<string, any>();
    for (const row of allTrends) {
      const nk = normalizeKeyword(row.keyword || "");
      const key = `${nk}||${row.category || ""}||${row.country || "US"}`;
      const existing = mergeMap.get(key);
      if (existing) {
        existing.total_views = Math.max(existing.total_views, Number(row.total_views) || 0);
        existing.reel_count += Number(row.reel_count) || 0;
        // Merge related_tags frequency
        const tags: string[] = Array.isArray(row.related_tags) ? row.related_tags : [];
        for (const tag of tags) {
          existing._tagFreq.set(tag, (existing._tagFreq.get(tag) || 0) + 1);
        }
      } else {
        const tagFreq = new Map<string, number>();
        const tags: string[] = Array.isArray(row.related_tags) ? row.related_tags : [];
        for (const tag of tags) {
          tagFreq.set(tag, (tagFreq.get(tag) || 0) + 1);
        }
        mergeMap.set(key, {
          keyword: nk,
          category: row.category || null,
          country: row.country || "US",
          total_views: Number(row.total_views) || 0,
          reel_count: Number(row.reel_count) || 0,
          _tagFreq: tagFreq,
        });
      }
    }

    // Recalculate score and finalize related_tags after aggregation
    for (const entry of mergeMap.values()) {
      entry.score = Math.round(entry.reel_count * Math.log10(entry.total_views + 1) * 100) / 100;
      // Convert tag frequency map to sorted top-10 array
      const tagFreq: Map<string, number> = entry._tagFreq;
      entry.related_tags = [...tagFreq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([tag]) => tag);
      delete entry._tagFreq;
    }

    // Step 5: Group by category + country, sort by score desc, assign rank
    const groups = new Map<string, any[]>();
    for (const row of mergeMap.values()) {
      const gk = `${row.category || ""}||${row.country}`;
      if (!groups.has(gk)) groups.set(gk, []);
      groups.get(gk)!.push(row);
    }

    const platformRows: any[] = [];
    for (const [, items] of groups) {
      items.sort((a: any, b: any) => (b.score || 0) - (a.score || 0));
      items.forEach((row: any, idx: number) => {
        const lookupKey = `${row.keyword}||${row.country}`;
        const topReels = reelLookup.get(lookupKey) || [];

        const seen = new Set<string>();
        const relatedVideos = topReels
          .map((r) => {
            let url = r.url;
            const reelMatch = url.match(/\/reels?\/([A-Za-z0-9_-]+)/);
            if (reelMatch) {
              url = `https://www.instagram.com/reel/${reelMatch[1]}/`;
            }
            return { url, thumbnail_url: r.thumbnail_url, username: r.username || "" };
          })
          .filter((r) => {
            if (seen.has(r.url)) return false;
            seen.add(r.url);
            return true;
          })
          .slice(0, MAX_REELS_PER_KEYWORD);

        platformRows.push({
          platform: "instagram",
          country_code: row.country,
          category: row.category,
          topic: row.keyword,
          rank: idx + 1,
          view_count: Math.round(row.total_views),
          video_count: row.reel_count,
          engagement_count: null,
          is_new: false,
          period,
          trending_histogram: null,
          related_videos: relatedVideos.length > 0 ? relatedVideos : null,
          related_tags: row.related_tags && row.related_tags.length > 0 ? row.related_tags : null,
          source_url: relatedVideos[0]?.url || null,
          fetch_date: targetDate,
          rank_diff: null,
        });
      });
    }

    // Step 5b: Override default categories using Claude for topics that landed in Entertainment/General
    const categoryCache = new Map<string, string>();
    for (const row of platformRows) {
      row.category = await resolveCategory(supabase, row.topic, row.category, categoryCache);
    }

    // Step 6: Delete existing instagram rows for this date and period
    const { error: delError } = await supabase
      .from("platform_trends")
      .delete()
      .eq("platform", "instagram")
      .eq("fetch_date", targetDate)
      .eq("period", period);
    if (delError) throw delError;

    // Step 7: Upsert in batches
    const BATCH = 500;
    let upserted = 0;
    for (let i = 0; i < platformRows.length; i += BATCH) {
      const batch = platformRows.slice(i, i + BATCH);
      const { error } = await supabase
        .from("platform_trends")
        .upsert(batch, { onConflict: "platform,country_code,topic,category,period,fetch_date" });
      if (error) throw error;
      upserted += batch.length;
    }

    console.log(`Upserted ${upserted} platform_trends rows for instagram ${targetDate} period=${period}`);

    return new Response(
      JSON.stringify({ success: true, date: targetDate, period, upserted }),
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
