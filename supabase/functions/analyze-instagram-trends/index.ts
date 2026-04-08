import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BLACKLIST = new Set([
  // Platform / engagement generics
  "fyp","viral","reels","trending","explore","foryou","instagram","shorts",
  "tiktok","video","like","follow","share","comment","instagood","explorepage",
  "datespot","aesthetic","asmr","trendingreels","reelsviral","cumbakünefe",
  "reelsinstagram","reelsvideo","reelsindia","viralreels","viralvideo","goviral",
  "fypage","foryoupage","pour","pourtoi","parati","xyzbca","xyzabc","capcut",
  "reelitfeelit","reelkarofeelkaro","fbreels","insta","instareels","instadaily",
  "instapost","instagramreels","kesfet","kesif","kesifte","trend","fypシ",
  "fyppage","fypviral",
  // Old blacklist items
  "reelsfeed","viralpost","instafood","instafit",
  "photooftheday","picoftheday","throwback","tbt",
  // Generic / lifestyle
  "food","foodie","recipe","cooking","baking","healthyfood","vegan",
  "foodphotography","homecooking","foodtok","yummy","restaurant","cafe","coffee",
  "fashion","ootd","outfit","streetwear","style","music","travel","sports",
  "gaming","beauty","skincare","makeup","fitness","gym","workout","motivation",
  "moda","yemek","spor","muzik","seyahat","araba","egitim","teknoloji",
  "lifestyle","inspiration","mindset","selflove",
  "love","life","happy","fun","good","best","new","top","hot","cool",
  "amazing","awesome","beautiful","cute","nice","wow","lol","omg",
  // Turkish scraping topics / generics
  "tatli","kahve","kahvalti","nepisirsem","vejetaryen","sagliklibeslenme",
  "tarif","yemektarifleri","datespot",
  "kesfet","keşfet","keşfetteyiz","işbirliği",
]);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Build dynamic blacklist from hashtag_topics and usernames
    const dynamicBlacklist = new Set(BLACKLIST);

    // Paginated fetch for hashtag_topics
    {
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("instagram_reels")
          .select("hashtag_topic")
          .not("hashtag_topic", "is", null)
          .range(from, from + 999);
        if (error) throw error;
        if (!data || data.length === 0) break;
        for (const row of data) {
          dynamicBlacklist.add((row.hashtag_topic as string).toLowerCase());
        }
        if (data.length < 1000) break;
        from += 1000;
      }
    }

    // Paginated fetch for usernames
    {
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("instagram_reels")
          .select("username")
          .not("username", "is", null)
          .range(from, from + 999);
        if (error) throw error;
        if (!data || data.length === 0) break;
        for (const row of data) {
          dynamicBlacklist.add((row.username as string).toLowerCase());
        }
        if (data.length < 1000) break;
        from += 1000;
      }
    }

    console.log(`Dynamic blacklist size: ${dynamicBlacklist.size}`);

    // Fetch all instagram_reels
    let allReels: any[] = [];
    let from = 0;
    const PAGE = 1000;
    while (true) {
      const { data, error } = await supabase
        .from("instagram_reels")
        .select("hashtags, view_count, post_url, image_url, category, country")
        .range(from, from + PAGE - 1);
      if (error) throw error;
      if (!data || data.length === 0) break;
      allReels = allReels.concat(data);
      if (data.length < PAGE) break;
      from += PAGE;
    }

    console.log(`Fetched ${allReels.length} reels`);

    // Aggregate per keyword+category+country
    const map = new Map<string, {
      keyword: string;
      category: string | null;
      country: string;
      reel_count: number;
      total_views: number;
      best_view: number;
      example_post_url: string | null;
      example_image_url: string | null;
    }>();

    for (const reel of allReels) {
      const hashtags: string[] | null = reel.hashtags;
      if (!hashtags || hashtags.length === 0) continue;

      const viewCount = Number(reel.view_count) || 0;
      const category = reel.category || null;
      const country = reel.country || "US";

      for (const raw of hashtags) {
        const kw = raw.replace(/^#/, "").toLowerCase().trim();
        if (!kw || dynamicBlacklist.has(kw)) continue;

        const key = `${kw}||${category}||${country}`;
        const existing = map.get(key);

        if (existing) {
          existing.reel_count += 1;
          existing.total_views += viewCount;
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
            reel_count: 1,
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
    const today = new Date().toISOString().slice(0, 10);
    const { error: delError } = await supabase
      .from("instagram_trends")
      .delete()
      .eq("scraped_date", today);
    if (delError) throw delError;
    console.log(`Deleted existing rows for ${today}`);

    // Build rows
    const rows = Array.from(map.values()).map((v) => ({
      keyword: v.keyword,
      category: v.category,
      country: v.country,
      reel_count: v.reel_count,
      total_views: v.total_views,
      score: Math.round(v.reel_count * Math.log10(v.total_views + 1) * 100) / 100,
      example_post_url: v.example_post_url,
      example_image_url: v.example_image_url,
      scraped_date: today,
    }));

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

    console.log(`Upserted ${upserted} trends`);

    return new Response(
      JSON.stringify({ success: true, trends_count: upserted }),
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
