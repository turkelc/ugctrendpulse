import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const IG_KEYWORD_BLACKLIST = new Set([
  // Beauty & Personal Care
  "skincare","makeup","beauty","skincareroutine","glowup","selfcare","nailart","hairstyle","grwm","cosmetics",
  // Pets & Animals
  "pets","dogsofinstagram","catsofinstagram","puppy","kitten","doglife","catlife","petcare","wildlife","animals","dogs","cats",
  // Gaming
  "gaming","roblox","minecraft","valorant","fortnite","playstation","xbox","gta","pokemon","esports","streamer","videogames","gameplay",
  // Entertainment
  "celebrity","popculture","netflix","tvshow","series","movies","trailer","reaction","fandom","drama","streaming","watchlist",
  // Food & Beverage
  "food","foodie","recipe","cooking","baking","healthyfood","vegan","foodphotography","homecooking","foodtok","yummy","restaurant","cafe","coffee","datespot",
  // Music
  "newmusic","music","pop","rnb","edm","rap","spotify","song","livemusic","beats","artist","concert",
  // Travel
  "travel","wanderlust","explore","adventure","vacation","travelphotography","backpacking","cityguide","roadtrip","hiddengems","holiday","tourist","trip",
  // Sports & Fitness
  "sports","football","basketball","soccer","nba","fitness","running","gym","workout","athlete","gymmotivation","weightloss",
  // Education
  "study","lifehacks","didyouknow","history","howto","tips","language","studytok","learnontiktok","school","schooltok","college",
  // DIY & How-to
  "diy","tutorial","homedesign","interiordesign","crafts","homemade","satisfying",
  // People & Blogs / Lifestyle
  "vlog","dayinmylife","storytime","aesthetic","family","motivation","mindset","selflove","inspiration","contentcreator","influencer","lifeupdate",
  // Science & Tech
  "science","tech","ai","space","innovation","gadgets","coding","programming","robotics","future","startup","engineering","data",
  // Ads
  "ad","ads","notanad","noad","partnership",
  // Fashion & Apparel
  "fashion","ootd","outfit","streetwear","style","lookbook","sneakers","accessories","menswear","womenswear","outfitinspo",
  // Turkish — Apparel
  "moda","kombin","sokakmodasi","sporayakkabi","stil","tarz","giyim","aksesuar","hazirlan","kadinmodasi","gununkombini","stilonerisi",
  // Turkish — Beauty
  "ciltbakimi","makyaj","guzellik","oje","manikur","sacbakimi","kozmetik","sacmodeli","bakim",
  // Turkish — Pets
  "kopek","kedi","evcilhayvan","yavrukopek","yavrukedi","hayvansevgisi","patidostu",
  // Turkish — Gaming
  "oyun","mobiloyun","valorantturkish","yayinci","konsol",
  // Turkish — Entertainment
  "turkdizileri","turkdizi","dizi","film","filmonerisi","dizionerisi","kanald","nowtv","magazin","tiyatro","sinema","oyuncu",
  // Turkish — Food
  "yemek","yemektarifleri","tarif","kahve","kahvalti","tatli","nepisirsem","vejetaryen","sagliklibeslenme",
  // Turkish — Music
  "turkcemuzik","muzik","sarki","turkcerap","canlimuzik","konser","sanatci","sarkici","yenisarki",
  // Turkish — Travel
  "seyahat","gezi","tatil","gezgin","gezilecekyerler","gezirehberi","rotalar","yolculuk","tur","doga",
  // Turkish — Sports
  "spor","futbolcu","superlig","basketbol","motivasyon","kosu","antrenman","sporsalonu","sporcu","zayiflama","diyet","saglikliyasam","vucutgelistirme",
  // Turkish — Autos
  "araba","otomobil","motorsiklet","surucu","modifiye","elektrikliaraba","kamyon","trafik",
  // Turkish — Education
  "egitim","ogrenci","ders","bilgi","tarih","okul","universite","sinav","kutuphane",
  // Turkish — DIY
  "kendinyap","elisi","evdekorasyon","pratik","dekorasyon","tasarim","pratikbilgiler",
  // Turkish — Lifestyle
  "gunluk","yasam","ilham","aile","hikaye",
  // Turkish — Science & Tech
  "teknoloji","yapayzeka","yazilim","bilisim","bilim","uzay","inovasyon","girisim","robot","kodlama",
  // Turkish — Ads
  "reklam","reklamdegil","isbirligi","sponsorlu","tanitim",
  // Generic / platform
  "game","movie","cat","dog","video","photo","post","like","follow","share","comment",
  "reels","reel","instagram","tiktok","shorts","fyp","viral","trending","foryoupage",
  "instagood","explorepage","keşfet","keşfetteyiz","kesfet","kesfetteyiz","funny","viralvideos",
]);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Accept optional scraped_date param for backfilling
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

    // Fetch all instagram_trends for the target date (paginated)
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

    // Filter out blacklisted keywords before processing
    const beforeFilter = allTrends.length;
    allTrends = allTrends.filter((row: any) => {
      const kw = (row.keyword || "").toLowerCase().trim();
      return !IG_KEYWORD_BLACKLIST.has(kw);
    });
    console.log(`Filtered ${beforeFilter - allTrends.length} blacklisted keywords, ${allTrends.length} remaining`);

    if (allTrends.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No data for this date", date: targetDate }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Group by category + country, sort by score desc, assign rank
    const groups = new Map<string, any[]>();
    for (const row of allTrends) {
      const key = `${row.category || ""}||${row.country || "US"}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }

    const platformRows: any[] = [];
    for (const [, items] of groups) {
      // Sort by score descending
      items.sort((a: any, b: any) => (b.score || 0) - (a.score || 0));
      items.forEach((row: any, idx: number) => {
        const relatedVideos = row.example_post_url
          ? [{ url: row.example_post_url, thumbnail_url: row.example_image_url || "" }]
          : null;

        platformRows.push({
          platform: "instagram",
          country_code: row.country || "US",
          category: row.category || null,
          topic: row.keyword,
          rank: idx + 1,
          view_count: Math.round(row.total_views || 0),
          video_count: row.reel_count || 0,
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

    // Delete existing instagram rows for this date before upserting
    const { error: delError } = await supabase
      .from("platform_trends")
      .delete()
      .eq("platform", "instagram")
      .eq("fetch_date", targetDate);
    if (delError) throw delError;

    // Upsert in batches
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
