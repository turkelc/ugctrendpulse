import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function parseViewCount(raw: string | number): number {
  if (typeof raw === "number") {
    // Bright Data sometimes sends 2.2 meaning 2.2M, or 579 meaning 579K
    // We'll handle this contextually from caption parsing
    return raw;
  }
  const s = String(raw).trim().toUpperCase();
  const match = s.match(/^([\d.]+)\s*([MKB])?$/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const suffix = match[2];
  if (suffix === "M") return Math.round(num * 1_000_000);
  if (suffix === "K") return Math.round(num * 1_000);
  if (suffix === "B") return Math.round(num * 1_000_000_000);
  return Math.round(num);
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
  // e.g. https://www.instagram.com/explore/tags/food/ → food
  // or https://www.instagram.com/popular/cooking → cooking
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
  // VIEW_COUNT is like 2.2M, 579K, 142K, 36.5K, 3M, etc.
  // The username is repeated twice, then view count with M/K/B suffix
  const creatorPattern = /(\S+)\s+\1\s+([\d.]+[MKBmkb])\s/g;
  
  const creators: CreatorEntry[] = [];
  const matches: { index: number; username: string; viewStr: string }[] = [];

  let m;
  while ((m = creatorPattern.exec(caption)) !== null) {
    matches.push({
      index: m.index,
      username: m[1].replace(/\.{3,}$/, ""), // remove trailing dots from truncated names
      viewStr: m[2],
    });
  }

  if (matches.length === 0) return [];

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const contentStart = current.index + caption.slice(current.index).match(/(\S+)\s+\1\s+[\d.]+[MKBmkb]\s/)![0].length;
    const contentEnd = i + 1 < matches.length ? matches[i + 1].index : caption.length;
    const rawContent = caption.slice(contentStart, contentEnd).trim();

    // The content is often duplicated (caption repeated twice). Take first half if duplicated.
    let content = rawContent;
    const halfLen = Math.floor(content.length / 2);
    if (halfLen > 20) {
      const firstHalf = content.slice(0, halfLen).trim();
      const secondHalf = content.slice(halfLen).trim();
      // Check if second half starts similarly to first half (fuzzy dedup)
      if (secondHalf.startsWith(firstHalf.slice(0, Math.min(30, firstHalf.length)))) {
        content = firstHalf;
      }
    }

    creators.push({
      username: current.username,
      viewCount: parseViewCount(current.viewStr),
      captionText: content,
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

      console.log(`Processing group "${group.hashtag}" with ${posts.length} posts, topic: ${hashtagTopic}`);

      for (const post of posts) {
        const caption = (post.caption as string) || "";
        const creators = parseCreatorsFromCaption(caption);

        if (creators.length === 0) {
          // Fallback: insert the post as-is if we can't parse creators
          const hashtags = extractHashtags(caption);
          rows.push({
            platform: "instagram",
            username: null,
            view_count: typeof post.view_count === "number" ? post.view_count : 0,
            hashtags: hashtags.length > 0 ? hashtags : null,
            clean_caption: cleanCaption(caption),
            post_url: post.post_url || null,
            image_url: post.image_url || null,
            hashtag_topic: hashtagTopic,
            category: null,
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
            post_url: post.post_url || null,
            image_url: post.image_url || null,
            hashtag_topic: hashtagTopic,
            category: null,
            scraped_at: new Date().toISOString(),
          });
        }
      }
    }

    console.log(`Total rows to insert: ${rows.length}`);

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
