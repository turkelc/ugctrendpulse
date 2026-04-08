import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    let targetDate: string | null = null;
    try {
      const body = await req.json();
      targetDate = body.scraped_date || null;
    } catch {
      // no body is fine
    }

    if (!targetDate) {
      targetDate = new Date().toISOString().slice(0, 10);
    }

    console.log(`Processing instagram_trends for date: ${targetDate}`);

    let allTrends: any[] = [];
    let from = 0;
    const PAGE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("instagram_trends")
        .select("keyword, category, country, score, total_views, reel_count, example_post_url, example_image_url, scraped_date")
        .eq("scraped_date", targetDate)
        .range(from, from + PAGE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      allTrends = allTrends.concat(data);
      if (data.length < PAGE) break;
      from += PAGE;
    }

    console.log(`Fetched ${allTrends.length} instagram_trends rows for ${targetDate}`);

    const beforeFilter = allTrends.length;
    allTrends = allTrends.filter((row: any) => {
      const kw = normalizeKeyword(row.keyword || "");
      return Boolean(kw) && !IG_KEYWORD_BLACKLIST.has(kw);
    });
    console.log(`Filtered ${beforeFilter - allTrends.length} blacklisted keywords, ${allTrends.length} remaining`);

    if (allTrends.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No data for this date", date: targetDate }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Merge rows whose normalized keyword collides (e.g. köpek + kopek → kopek)
    const mergeMap = new Map<string, any>();
    for (const row of allTrends) {
      const nk = normalizeKeyword(row.keyword || "");
      const key = `${nk}||${row.category || ""}||${row.country || "US"}`;
      const existing = mergeMap.get(key);
      if (existing) {
        existing.total_views += Number(row.total_views) || 0;
        existing.reel_count += Number(row.reel_count) || 0;
        existing.score += Number(row.score) || 0;
        if ((Number(row.score) || 0) > (existing._bestScore || 0)) {
          existing._bestScore = Number(row.score) || 0;
          existing.example_post_url = row.example_post_url;
          existing.example_image_url = row.example_image_url;
        }
      } else {
        mergeMap.set(key, {
          keyword: nk,
          category: row.category || null,
          country: row.country || "US",
          total_views: Number(row.total_views) || 0,
          reel_count: Number(row.reel_count) || 0,
          score: Number(row.score) || 0,
          _bestScore: Number(row.score) || 0,
          example_post_url: row.example_post_url,
          example_image_url: row.example_image_url,
        });
      }
    }

    // Group by category + country, sort by score desc, assign rank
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
        const relatedVideos = row.example_post_url
          ? [{ url: row.example_post_url, thumbnail_url: row.example_image_url || "" }]
          : null;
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
          period: 7,
          trending_histogram: null,
          related_videos: relatedVideos,
          source_url: row.example_post_url || null,
          fetch_date: targetDate,
          rank_diff: null,
        });
      });
    }

    const { error: delError } = await supabase
      .from("platform_trends")
      .delete()
      .eq("platform", "instagram")
      .eq("fetch_date", targetDate);
    if (delError) throw delError;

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

    console.log(`Upserted ${upserted} platform_trends rows for instagram ${targetDate}`);

    return new Response(
      JSON.stringify({ success: true, date: targetDate, upserted }),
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