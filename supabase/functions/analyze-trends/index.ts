import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface TrendRequest {
  industry: string;
  location: string;
  ageGroup: string;
  platforms?: string[];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { industry, location, ageGroup, platforms } = await req.json() as TrendRequest;
    
    console.log("Analyzing trends for:", { industry, location, ageGroup, platforms });

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const platformList = platforms?.length ? platforms.join(", ") : "TikTok, Instagram, YouTube, Twitter/X";
    
    const systemPrompt = `You are a social media trend analyst specializing in UGC (User Generated Content) trends. Your job is to identify trending topics, hashtags, sounds, and content formats that creators can leverage.

Always respond with a JSON object containing an array of trends. Each trend should have:
- title: The trend name or topic
- description: Brief explanation of the trend
- platforms: Array of platforms where it's trending (TikTok, Instagram, YouTube, Twitter)
- momentum: "hot" (explosive growth), "rising" (growing steadily), "stable" (consistent), or "fading" (declining)
- hashtags: Array of related hashtags
- contentIdeas: Array of 2-3 content ideas for UGC creators
- estimatedReach: Approximate potential reach (e.g., "1M-5M", "500K-1M")
- examplePosts: Array of 2-3 example viral/trending posts with: creator (realistic username like @fitnessjenna or @techbro_mike), description (specific post description), engagement (e.g., "2.5M views", "500K likes"), platform (TikTok/Instagram/YouTube), videoHook (the opening line or hook that made it viral, e.g., "POV: You finally tried..." or "Wait for it...")
- potentialPartners: Array of 2-3 companies/brands that would be interested in sponsoring this type of content with: name (company name), industry (their sector), reason (why they'd want to partner)

Focus on actionable trends that UGC creators can actually use for their content.`;

    const userPrompt = `Find the top 6 trending topics for UGC content creators right now with these parameters:
- Industry/Niche: ${industry || "General/Lifestyle"}
- Target Location: ${location || "Global"}
- Target Age Group: ${ageGroup || "18-34"}
- Platforms: ${platformList}

Return ONLY a valid JSON object with a "trends" array. No markdown, no explanation, just the JSON.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add credits to continue." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("No content in AI response");
    }

    console.log("Raw AI response:", content);

    // Parse the JSON response
    let trends;
    try {
      // Remove markdown code blocks if present
      let cleanContent = content.trim();
      if (cleanContent.startsWith("```")) {
        cleanContent = cleanContent.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
      }
      
      // Try to parse the cleaned content
      const parsed = JSON.parse(cleanContent);
      
      // Handle both array format and object with trends key
      if (Array.isArray(parsed)) {
        trends = { trends: parsed };
      } else {
        trends = parsed;
      }
    } catch (parseError) {
      console.error("Failed to parse AI response:", parseError);
      throw new Error("Failed to parse trend data");
    }

    return new Response(JSON.stringify(trends), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error analyzing trends:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});