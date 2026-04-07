import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function extractHashtags(caption: string): string[] {
  if (!caption) return [];
  const matches = caption.match(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g);
  return matches ? matches.map((h) => h.slice(1).toLowerCase()) : [];
}

function cleanCaption(caption: string): string {
  if (!caption) return "";
  // Remove hashtags, mentions, URLs, and extra whitespace
  return caption
    .replace(/#[\w\u00C0-\u024F\u0400-\u04FF]+/g, "")
    .replace(/@[\w.]+/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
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

    // Bright Data sends an array of posts or a single object
    const posts = Array.isArray(payload) ? payload : [payload];

    if (posts.length === 0) {
      return new Response(JSON.stringify({ success: true, inserted: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log(`Processing ${posts.length} Instagram posts...`);

    const rows = posts.map((post: Record<string, unknown>) => {
      const caption = (post.caption as string) || (post.description as string) || "";
      const hashtags = extractHashtags(caption);
      const username =
        (post.username as string) ||
        (post.ownerUsername as string) ||
        ((post.owner as Record<string, unknown>)?.username as string) ||
        null;

      return {
        platform: "instagram",
        username,
        view_count: (post.videoViewCount as number) ||
          (post.viewCount as number) ||
          (post.video_view_count as number) ||
          (post.playCount as number) ||
          0,
        hashtags: hashtags.length > 0 ? hashtags : null,
        clean_caption: cleanCaption(caption),
        post_url:
          (post.url as string) ||
          (post.postUrl as string) ||
          (post.shortcode ? `https://www.instagram.com/reel/${post.shortcode}/` : null),
        image_url:
          (post.displayUrl as string) ||
          (post.thumbnailUrl as string) ||
          (post.thumbnail_url as string) ||
          null,
        hashtag_topic: hashtags.length > 0 ? hashtags[0] : null,
        category: null,
        scraped_at: new Date().toISOString(),
      };
    });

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
