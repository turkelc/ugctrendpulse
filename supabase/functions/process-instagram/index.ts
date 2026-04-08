import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// --- Category mapping from hashtag_topic ---
const CATEGORY_MAP: Record<string, string> = {
  cooking: "Food & Beverage",
  food: "Food & Beverage",
  foodie: "Food & Beverage",
  recipe: "Food & Beverage",
  recipes: "Food & Beverage",
  baking: "Food & Beverage",
  dessert: "Food & Beverage",
  chef: "Food & Beverage",
  yemek: "Food & Beverage",
  healthyfood: "Food & Beverage",
  vegan: "Food & Beverage",
  foodphotography: "Food & Beverage",
  homecooking: "Food & Beverage",
  yummy: "Food & Beverage",
  restaurant: "Food & Beverage",
  cafe: "Food & Beverage",
  coffee: "Food & Beverage",
  fitness: "Sports",
  gym: "Sports",
  workout: "Sports",
  sport: "Sports",
  sports: "Sports",
  football: "Sports",
  basketball: "Sports",
  beauty: "Beauty & Personal Care",
  makeup: "Beauty & Personal Care",
  skincare: "Beauty & Personal Care",
  fashion: "Apparel & Accessories",
  style: "Apparel & Accessories",
  outfit: "Apparel & Accessories",
  gaming: "Gaming",
  games: "Gaming",
  game: "Gaming",
  music: "Music",
  singer: "Music",
  dance: "Music",
  travel: "Travel & Events",
  pets: "Pets & Animals",
  dogs: "Pets & Animals",
  cats: "Pets & Animals",
  animals: "Pets & Animals",
  comedy: "Comedy",
  funny: "Comedy",
  komedi: "Comedy",
  education: "Education",
  learn: "Education",
  tutorial: "Education",
  tech: "Science & Technology",
  technology: "Science & Technology",
  teknoloji: "Science & Technology",
  diy: "How-to & Style",
  howto: "How-to & Style",
  craft: "How-to & Style",
  foodtok: "Food & Beverage",
};

function mapCategory(hashtagTopic: string | null): string | null {
  if (!hashtagTopic) return null;
  return CATEGORY_MAP[hashtagTopic.toLowerCase()] || null;
}

function parseViewCount(raw: string): number {
  if (!raw) return 0;
  const s = raw.trim();

  // Supported formats: "2.2M", "579K", "120 k", "86,1 B", "1,3 Mn", "3.640", "9,695", "889K"
  // B = Bin (Turkish thousand), K/k = thousand, M = Million, Mn = Million
  const suffixMatch = s.match(/^([\d.,]+)\s*(Mn|M|K|k|B|b)$/);
  if (suffixMatch) {
    // Normalize: replace comma with dot for decimal parsing
    const num = parseFloat(suffixMatch[1].replace(/,/g, "."));
    const suffix = suffixMatch[2];
    if (suffix === "Mn" || suffix === "M") return Math.round(num * 1_000_000);
    if (suffix === "K" || suffix === "k" || suffix === "B" || suffix === "b") return Math.round(num * 1_000);
  }

  // No suffix — "3.640", "9,695", "8.731" → strip dots and commas, parse as integer
  const cleaned = s.replace(/[.,]/g, "");
  const parsed = parseInt(cleaned, 10);
  return isNaN(parsed) ? 0 : parsed;
}

function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g);
  return matches ? [...new Set(matches.map((h) => h.slice(1).toLowerCase()))] : [];
}

function cleanCaption(text: string): string {
  if (!text) return "";
  return text
    .replace(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g, "")
    .replace(/@[\w.]+/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractHashtagTopic(inputUrl: string): string | null {
  if (!inputUrl) return null;
  const segments = inputUrl.replace(/\/+$/, "").split("/");
  const last = segments[segments.length - 1];
  return last ? last.toLowerCase() : null;
}

interface CreatorEntry {
  username: string;
  viewCount: number;
  captionText: string;
}

function parseCreatorsFromCaption(caption: string): CreatorEntry[] {
  if (!caption) return [];

  // Pattern: username username VIEW_COUNT content...
  // Username may be truncated with "..." (e.g. katewilltryan... katewilltryan...)
  const creatorPattern = /([\w][\w.]*(?:\.{3})?)\s+\1\s+([\d.,]+\s*[BbMmKk]?[Nn]?)\s/g;

  const creators: CreatorEntry[] = [];
  const matchPositions: { index: number; fullMatchLen: number; username: string; viewStr: string }[] = [];

  let m;
  while ((m = creatorPattern.exec(caption)) !== null) {
    const rawUsername = m[1].replace(/\.{3,}$/, "");
    matchPositions.push({
      index: m.index,
      fullMatchLen: m[0].length,
      username: rawUsername,
      viewStr: m[2],
    });
  }

  if (matchPositions.length === 0) return [];

  for (let i = 0; i < matchPositions.length; i++) {
    const current = matchPositions[i];
    const contentStart = current.index + current.fullMatchLen;
    const contentEnd = i + 1 < matchPositions.length ? matchPositions[i + 1].index : caption.length;
    let rawContent = caption.slice(contentStart, contentEnd).trim();

    // Deduplicate: caption text is often repeated twice
    const halfLen = Math.floor(rawContent.length / 2);
    if (halfLen > 15) {
      const firstHalf = rawContent.slice(0, halfLen).trim();
      const secondHalf = rawContent.slice(halfLen).trim();
      const compareLen = Math.min(25, firstHalf.length);
      if (compareLen > 5 && secondHalf.startsWith(firstHalf.slice(0, compareLen))) {
        rawContent = firstHalf;
      }
    }

    creators.push({
      username: current.username,
      viewCount: parseViewCount(current.viewStr),
      captionText: rawContent,
    });
  }

  return creators;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const payload = await req.json();
    console.log("Raw payload:", JSON.stringify(payload).slice(0, 5000));

    // Bright Data sends: [{ hashtag, posts: [...], input: { url } }]
    const hashtagGroups = Array.isArray(payload) ? payload : [payload];

    const rows: Record<string, unknown>[] = [];

    for (const group of hashtagGroups) {
      const posts = group.posts || [];
      const hashtagTopic = extractHashtagTopic(group.input?.url || "") ||
                           (group.hashtag ? group.hashtag.toLowerCase() : null);
      const category = mapCategory(hashtagTopic);

      console.log(`Processing group "${group.hashtag}" with ${posts.length} posts, topic: ${hashtagTopic}, category: ${category}`);

      for (const post of posts) {
        const caption = (post.caption as string) || "";
        const postImageUrl = (post.image_url as string) || null;
        const postUrl = (post.post_url as string) || null;
        const creators = parseCreatorsFromCaption(caption);

        console.log(`Post ${postUrl}: parsed ${creators.length} creators from caption (len=${caption.length})`);

        if (creators.length === 0) {
          // Fallback: insert the post as-is with null username
          const hashtags = extractHashtags(caption);
          rows.push({
            platform: "instagram",
            username: null,
            view_count: 0,
            hashtags: hashtags.length > 0 ? hashtags : null,
            clean_caption: cleanCaption(caption),
            post_url: postUrl,
            image_url: postImageUrl,
            hashtag_topic: hashtagTopic,
            category,
            scraped_at: new Date().toISOString(),
          });
          continue;
        }

        for (const creator of creators) {
          const hashtags = extractHashtags(creator.captionText);
          rows.push({
            platform: "instagram",
            username: creator.username,
            view_count: creator.viewCount,
            hashtags: hashtags.length > 0 ? hashtags : null,
            clean_caption: cleanCaption(creator.captionText),
            post_url: postUrl,
            image_url: postImageUrl,
            hashtag_topic: hashtagTopic,
            category,
            scraped_at: new Date().toISOString(),
          });
        }
      }
    }

    console.log(`Total rows to insert: ${rows.length}`);
    if (rows.length > 0) {
      console.log("Sample row:", JSON.stringify(rows[0]));
    }

    // Insert in batches of 50
    let inserted = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i += 50) {
      const batch = rows.slice(i, i + 50);
      const { error } = await supabase.from("instagram_reels").insert(batch);

      if (error) {
        console.error(`Batch ${i} error:`, error.message);
        errors.push(`Batch ${i}: ${error.message}`);
      } else {
        inserted += batch.length;
      }
    }

    console.log(`Inserted ${inserted}/${rows.length} reels`);

    return new Response(
      JSON.stringify({ success: true, inserted, total: rows.length, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Fatal error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
