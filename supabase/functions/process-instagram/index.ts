import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CATEGORY_MAP: Record<string, string> = {
  cooking: "Food & Beverage", food: "Food & Beverage", foodie: "Food & Beverage",
  recipe: "Food & Beverage", recipes: "Food & Beverage", baking: "Food & Beverage",
  dessert: "Food & Beverage", chef: "Food & Beverage", yemek: "Food & Beverage",
  healthyfood: "Food & Beverage", vegan: "Food & Beverage", foodphotography: "Food & Beverage",
  homecooking: "Food & Beverage", yummy: "Food & Beverage", restaurant: "Food & Beverage",
  cafe: "Food & Beverage", coffee: "Food & Beverage",
  fitness: "Sports", gym: "Sports", workout: "Sports", sport: "Sports", sports: "Sports",
  football: "Sports", basketball: "Sports",
  beauty: "Beauty & Personal Care", makeup: "Beauty & Personal Care", skincare: "Beauty & Personal Care",
  fashion: "Apparel & Accessories", style: "Apparel & Accessories", outfit: "Apparel & Accessories",
  gaming: "Gaming", games: "Gaming", game: "Gaming",
  music: "Music", singer: "Music", dance: "Music",
  travel: "Travel & Events",
  pets: "Pets & Animals", dogs: "Pets & Animals", cats: "Pets & Animals", animals: "Pets & Animals",
  comedy: "Comedy", funny: "Comedy", komedi: "Comedy",
  education: "Education", learn: "Education", tutorial: "Education",
  tech: "Science & Technology", technology: "Science & Technology", teknoloji: "Science & Technology",
  diy: "How-to & Style", howto: "How-to & Style", craft: "How-to & Style",
};

function mapCategory(topic: string | null): string | null {
  if (!topic) return null;
  return CATEGORY_MAP[topic.toLowerCase()] || null;
}

function parseViewCountFromCaption(caption: string): number {
  // Pattern: username username VIEW_COUNT rest...
  const match = caption.match(/^\S+\s+\S+\s+([\d.,]+)\s*(mil|mn|m|k|b)?\s/i);
  if (!match) return 0;
  const numStr = match[1].replace(/,/g, ".");
  const num = parseFloat(numStr);
  if (isNaN(num)) return 0;
  const suffix = (match[2] || "").toLowerCase();
  if (suffix === "m" || suffix === "mil" || suffix === "mn") return Math.round(num * 1_000_000);
  if (suffix === "k") return Math.round(num * 1_000);
  if (suffix === "b") return Math.round(num * 1_000_000_000);
  // No suffix — if small number like 2.5, likely millions; if large like 208000, raw
  return Math.round(num);
}

function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g);
  return matches ? [...new Set(matches.map((h) => h.slice(1).toLowerCase()))] : [];
}

function cleanCaption(text: string): string {
  if (!text) return "";
  // Remove the "username username VIEW_COUNT" prefix
  const cleaned = text.replace(/^\S+\s+\S+\s+[\d.,]+\s*(?:mil|mn|m|k|b)?\s*/i, "");
  return cleaned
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

    const hashtagGroups = Array.isArray(payload) ? payload : [payload];
    const rows: Record<string, unknown>[] = [];

    for (const group of hashtagGroups) {
      const posts = group.posts || [];
      const hashtagTopic = extractHashtagTopic(group.input?.url || "") ||
                           (group.hashtag ? group.hashtag.toLowerCase() : null);
      const category = mapCategory(hashtagTopic);

      console.log(`Group "${group.hashtag}": ${posts.length} posts, topic=${hashtagTopic}, category=${category}`);

      for (const post of posts) {
        const caption = (post.caption as string) || "";
        const username = (post.username as string) || null;
        const postUrl = (post.post_url as string) || null;
        const imageUrl = (post.image_url as string) || null;
        // Parse view count: if payload value is small (< 10000), it's likely
        // abbreviated (e.g. 2.2 = 2.2M) — fall back to caption parsing
        const rawViewCount = post.view_count;
        const captionViewCount = parseViewCountFromCaption(caption);
        let viewCount: number;
        if (typeof rawViewCount === "number" && rawViewCount >= 10000) {
          viewCount = Math.round(rawViewCount);
        } else if (captionViewCount > 0) {
          viewCount = captionViewCount;
        } else if (typeof rawViewCount === "number" && rawViewCount > 0) {
          viewCount = Math.round(rawViewCount);
        } else {
          viewCount = 0;
        }
        const hashtags = extractHashtags(caption);

        rows.push({
          platform: "instagram",
          username,
          view_count: viewCount,
          hashtags: hashtags.length > 0 ? hashtags : null,
          clean_caption: cleanCaption(caption),
          post_url: postUrl,
          image_url: imageUrl,
          hashtag_topic: hashtagTopic,
          category,
          scraped_at: new Date().toISOString(),
        });
      }
    }

    console.log(`Total rows: ${rows.length}`);
    if (rows.length > 0) console.log("Sample:", JSON.stringify(rows[0]));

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

    console.log(`Inserted ${inserted}/${rows.length}`);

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
