import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { cleanTopicName } from "../_shared/topic-name.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TR_CHAR_MAP: Record<string, string> = { ö: "o", ü: "u", ş: "s", ğ: "g", ı: "i", ç: "c", İ: "i" };
const stripTurkish = (s: string) => s.replace(/[öüşğıçİ]/g, (ch) => TR_CHAR_MAP[ch] ?? ch);
const normalizeTr = (s: string) => stripTurkish(cleanTopicName(s.toLowerCase()));

// Only allow Latin + Turkish characters (no Cyrillic, Arabic, etc.)
const LATIN_TURKISH_ONLY = /^[a-zA-ZğüşıöçĞÜŞİÖÇ0-9\s\-_]+$/;

const BLACKLIST = new Set([
  "fyp","viral","reels","trending","explore","foryou","instagram","shorts",
  "tiktok","video","like","follow","share","comment","instagood","explorepage",
  "datespot","aesthetic","asmr","trendingreels","reelsviral","cumbakünefe",
  "reelsinstagram","reelsvideo","reelsindia","viralreels","viralvideo","goviral",
  "fypage","foryoupage","pour","pourtoi","parati","xyzbca","xyzabc","capcut",
  "reelitfeelit","reelkarofeelkaro","fbreels","insta","instareels","instadaily",
  "instapost","instagramreels","kesfet","kesif","kesifte","trend","fypシ",
  "fyppage","fypviral","reelsfeed","viralpost","instafood","instafit",
  "photooftheday","picoftheday","throwback","tbt",
  "lifestyle","inspiration","mindset","selflove",
  "love","life","happy","fun","good","best","new","top","hot","cool",
  "amazing","awesome","beautiful","cute","nice","wow","lol","omg",
  "contentcreator","influencer","lifeupdate","storytime","family",
  "vlog","dayinmylife",
  "food","foodie","recipe","cooking","baking","healthyfood","vegan",
  "foodphotography","homecooking","foodtok","yummy","restaurant","cafe","coffee",
  "skincare","makeup","beauty","skincareroutine","glowup","selfcare",
  "nailart","hairstyle","grwm","cosmetics",
  "pets","dogsofinstagram","catsofinstagram","puppy","kitten","doglife",
  "catlife","petcare","wildlife","animals","dogs","cats",
  "gaming","roblox","minecraft","valorant","fortnite","playstation","xbox",
  "gta","pokemon","esports","streamer","videogames","gameplay",
  "celebrity","popculture","netflix","tvshow","series","movies","trailer",
  "reaction","fandom","drama","streaming","watchlist",
  "newmusic","music","pop","rnb","edm","rap","spotify","song","livemusic",
  "beats","artist","concert",
  "travel","wanderlust","adventure","vacation","travelphotography",
  "backpacking","cityguide","roadtrip","hiddengems","holiday","tourist","trip",
  "sports","football","basketball","soccer","nba","fitness","running","gym",
  "workout","athlete","gymmotivation","weightloss","motivation",
  "study","lifehacks","didyouknow","history","howto","tips","language",
  "studytok","learnontiktok","school","schooltok","college",
  "diy","tutorial","homedesign","interiordesign","crafts","homemade","satisfying",
  "science","tech","ai","space","innovation","gadgets","coding","programming",
  "robotics","future","startup","engineering","data",
  "ad","ads","notanad","noad","partnership",
  "fashion","ootd","outfit","streetwear","style","lookbook","sneakers",
  "accessories","menswear","womenswear","outfitinspo",
  "moda","kombin","sokakmodasi","sporayakkabi","stil","tarz","giyim",
  "aksesuar","hazirlan","kadinmodasi","gununkombini","stilonerisi",
  "ciltbakimi","makyaj","guzellik","oje","manikur","sacbakimi","kozmetik",
  "sacmodeli","bakim",
  "kopek","kedi","evcilhayvan","yavrukopek","yavrukedi","hayvansevgisi","patidostu",
  "oyun","mobiloyun","valorantturkish","yayinci","konsol",
  "turkdizileri","turkdizi","dizi","film","filmonerisi","dizionerisi",
  "kanald","nowtv","magazin","tiyatro","sinema","oyuncu",
  "yemek","yemektarifleri","tarif","kahve","kahvalti","tatli","nepisirsem",
  "vejetaryen","sagliklibeslenme",
  "turkcemuzik","muzik","sarki","turkcerap","canlimuzik","konser","sanatci",
  "sarkici","yenisarki",
  "seyahat","gezi","tatil","gezgin","gezilecekyerler","gezirehberi",
  "rotalar","yolculuk","tur","doga",
  "spor","futbolcu","superlig","basketbol","motivasyon","kosu","antrenman",
  "sporsalonu","sporcu","zayiflama","diyet","saglikliyasam","vucutgelistirme",
  "araba","otomobil","motorsiklet","surucu","modifiye","elektrikliaraba",
  "kamyon","trafik",
  "egitim","ogrenci","ders","bilgi","tarih","okul","universite","sinav","kutuphane",
  "kendinyap","elisi","evdekorasyon","pratik","dekorasyon","tasarim","pratikbilgiler",
  "gunluk","yasam","ilham","aile","hikaye",
  "teknoloji","yapayzeka","yazilim","bilisim","bilim","uzay","inovasyon",
  "girisim","robot","kodlama",
  "reklam","reklamdegil","isbirligi","sponsorlu","tanitim",
  "kesfet","keşfet","keşfetteyiz","kesfetteyiz","işbirliği","benionecikar","beniöneçıkar",
].map(normalizeTr));

// Prefix blacklist — block any keyword STARTING with these
const PREFIX_BLACKLIST = [
  "interesting","amazing","awesome","incredible","funny","cute","cool","best",
  "new","latest","official","video","watch","see","look",
  "izle","kesfet","kesif","fyp","reels","reel","yzfr","mt07",
].map(normalizeTr);

function isBlacklistedKw(kw: string): boolean {
  if (BLACKLIST.has(kw)) return true;
  if (kw.length < 3) return true;
  if (!LATIN_TURKISH_ONLY.test(kw)) return true;
  for (const prefix of PREFIX_BLACKLIST) {
    if (kw.startsWith(prefix)) return true;
  }
  return false;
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
    try {
      const body = await req.json();
      targetDate = body?.target_date || new Date().toISOString().slice(0, 10);
    } catch {
      targetDate = new Date().toISOString().slice(0, 10);
    }

    console.log(`=== ANALYZE INSTAGRAM TRENDS for scraped_at date: ${targetDate} ===`);

    // Build dynamic blacklist from hashtag_topics and usernames (only from today's data)
    const dynamicBlacklist = new Set(BLACKLIST);

    // Paginated fetch for hashtag_topics (today only)
    {
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("instagram_reels")
          .select("hashtag_topic")
          .not("hashtag_topic", "is", null)
          .gte("scraped_at", `${targetDate}T00:00:00`)
          .lt("scraped_at", `${targetDate}T23:59:59.999999`)
          .range(from, from + 999);
        if (error) throw error;
        if (!data || data.length === 0) break;
        for (const row of data) {
          dynamicBlacklist.add(normalizeTr(row.hashtag_topic as string));
        }
        if (data.length < 1000) break;
        from += 1000;
      }
    }

    // Paginated fetch for usernames (today only)
    {
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("instagram_reels")
          .select("username")
          .not("username", "is", null)
          .gte("scraped_at", `${targetDate}T00:00:00`)
          .lt("scraped_at", `${targetDate}T23:59:59.999999`)
          .range(from, from + 999);
        if (error) throw error;
        if (!data || data.length === 0) break;
        for (const row of data) {
          dynamicBlacklist.add(normalizeTr(row.username as string));
        }
        if (data.length < 1000) break;
        from += 1000;
      }
    }

    console.log(`Dynamic blacklist size: ${dynamicBlacklist.size}`);

    // Fetch ONLY today's instagram_reels
    let allReels: any[] = [];
    let from = 0;
    const PAGE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("instagram_reels")
        .select("hashtags, view_count, post_url, image_url, category, country")
        .gte("scraped_at", `${targetDate}T00:00:00`)
        .lt("scraped_at", `${targetDate}T23:59:59.999999`)
        .range(from, from + PAGE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      allReels = allReels.concat(data);
      if (data.length < PAGE) break;
      from += PAGE;
    }

    console.log(`Fetched ${allReels.length} reels for date ${targetDate}`);

    if (allReels.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: `No reels found for ${targetDate}`, trends_count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Helper: extract normalized reel ID from any Instagram URL
    function extractReelId(url: string): string | null {
      const m = url.match(/\/reels?\/([A-Za-z0-9_-]+)/);
      return m ? m[1] : null;
    }

    // ---- Co-occurrence: build keyword → Set<reelId> and reelId → Set<keyword> ----
    const kwToPosts = new Map<string, Set<string>>();
    const postToKws = new Map<string, Set<string>>();

    for (const reel of allReels) {
      const hashtags: string[] | null = reel.hashtags;
      if (!hashtags || hashtags.length === 0 || !reel.post_url) continue;
      const reelId = extractReelId(reel.post_url);
      const postKey = reelId || reel.post_url;
      const validKws: string[] = [];
      for (const raw of hashtags) {
        const kw = normalizeTr(raw);
        if (!kw || dynamicBlacklist.has(kw) || isBlacklistedKw(kw)) continue;
        validKws.push(kw);
      }
      if (validKws.length === 0) continue;

      if (!postToKws.has(postKey)) postToKws.set(postKey, new Set());
      for (const kw of validKws) {
        postToKws.get(postKey)!.add(kw);
        if (!kwToPosts.has(kw)) kwToPosts.set(kw, new Set());
        kwToPosts.get(kw)!.add(postKey);
      }
    }

    // Compute related_tags for each keyword: top 10 co-occurring keywords
    function getRelatedTags(keyword: string): string[] {
      const posts = kwToPosts.get(keyword);
      if (!posts || posts.size === 0) return [];
      const coCount = new Map<string, number>();
      for (const postUrl of posts) {
        const kws = postToKws.get(postUrl);
        if (!kws) continue;
        for (const other of kws) {
          if (other === keyword) continue;
          coCount.set(other, (coCount.get(other) || 0) + 1);
        }
      }
      return [...coCount.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([tag]) => tag);
    }

    // Aggregate per keyword+category+country
    const map = new Map<string, {
      keyword: string;
      category: string | null;
      country: string;
      reelIds: Set<string>;
      total_views: number;
      best_view: number;
      example_post_url: string | null;
      example_image_url: string | null;
    }>();

    for (const reel of allReels) {
      const hashtags: string[] | null = reel.hashtags;
      if (!hashtags || hashtags.length === 0 || !reel.post_url) continue;

      const reelId = extractReelId(reel.post_url) || reel.post_url;
      const viewCount = Number(reel.view_count) || 0;
      const category = reel.category || null;
      const country = reel.country || "US";

      for (const raw of hashtags) {
        const kw = normalizeTr(raw);
        if (!kw || dynamicBlacklist.has(kw) || isBlacklistedKw(kw)) continue;

        const key = `${kw}||${category}||${country}`;
        const existing = map.get(key);

        if (existing) {
          if (!existing.reelIds.has(reelId)) {
            existing.reelIds.add(reelId);
            existing.total_views += viewCount;
          }
          if (viewCount > existing.best_view) {
            existing.best_view = viewCount;
            existing.example_post_url = reel.post_url;
            existing.example_image_url = reel.image_url;
          }
        } else {
          map.set(key, {
            keyword: kw,
            category,
            country,
            reelIds: new Set([reelId]),
            total_views: viewCount,
            best_view: viewCount,
            example_post_url: reel.post_url,
            example_image_url: reel.image_url,
          });
        }
      }
    }

    console.log(`Aggregated ${map.size} unique keyword+category+country combos`);

    // Delete today's existing rows before upserting
    const { error: delError } = await supabase
      .from("instagram_trends")
      .delete()
      .eq("scraped_date", targetDate);
    if (delError) throw delError;
    console.log(`Deleted existing rows for ${targetDate}`);

    // Build rows with related_tags
    const rows = Array.from(map.values())
      .filter((v) => v.reelIds.size >= 2)
      .map((v) => {
        const uniqueReelCount = v.reelIds.size;
        return {
          keyword: v.keyword,
          category: v.category,
          country: v.country,
          reel_count: uniqueReelCount,
          total_views: v.total_views,
          score: Math.round(uniqueReelCount * Math.log10(v.total_views + 1) * 100) / 100,
          example_post_url: v.example_post_url,
          example_image_url: v.example_image_url,
          scraped_date: targetDate,
          related_tags: getRelatedTags(v.keyword),
        };
      });

    // Upsert in batches
    const BATCH = 500;
    let upserted = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH);
      const { error } = await supabase
        .from("instagram_trends")
        .upsert(batch, { onConflict: "keyword,category,country,scraped_date" });
      if (error) throw error;
      upserted += batch.length;
    }

    console.log(`Upserted ${upserted} trends for ${targetDate}`);

    return new Response(
      JSON.stringify({ success: true, date: targetDate, trends_count: upserted }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
