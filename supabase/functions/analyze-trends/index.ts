import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireCronSecret } from "../_shared/cron-auth.ts";
import { apifyRunUrl, logApifyItemCapHit } from "../_shared/apify-cap.ts";
import { cleanTopicName } from "../_shared/topic-name.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const APIFY_ACTOR = "clockworks~tiktok-trends-scraper";
// No runs in the last 14 days: 1.5x the configured 50-result request and a
// conservative fallback charge ceiling.
const APIFY_SAFETY_CAP = { maxItems: 75, maxTotalChargeUsd: 0.50 };

// Country code mapping for Apify actor
const COUNTRY_MAP: Record<string, string> = {
  "United States": "US",
  "Turkey": "TR",
  "Israel": "IL",
  "United Kingdom": "GB",
  "Germany": "DE",
};

// Industry ID mapping for Apify actor
const INDUSTRY_MAP: Record<string, string> = {
  "Games": "3",
  "Food & Drink": "15",
  "Sports & Outdoor": "18",
  "News & Entertainment": "24",
  "Beauty & Personal Care": "21",
  "Fashion & Apparel": "22",
};

interface TrendRequest {
  country: string;
  period: string;
  industry: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = await requireCronSecret(req, corsHeaders);
  if (unauthorized) return unauthorized;

  try {
    const { country, period, industry } = await req.json() as TrendRequest;

    console.log("Fetching TikTok trends:", { country, period, industry });

    const APIFY_TOKEN = Deno.env.get("APIFY_TOKEN");
    if (!APIFY_TOKEN) {
      throw new Error("APIFY_TOKEN is not configured. Please add your Apify API token.");
    }

    const countryCode = COUNTRY_MAP[country] || "US";
    const periodDays = period === "30" ? "30" : "7";
    const industryId = INDUSTRY_MAP[industry] || "";

    // Build Apify actor input
    const actorInput: Record<string, unknown> = {
      adsCountryCode: countryCode,
      adsScrapeHashtags: true,
      adsTimeRange: periodDays,
      resultsPerPage: 50,
    };

    if (industryId) {
      actorInput.industry = industryId;
    }

    console.log("Apify actor input:", actorInput);

    // Call Apify actor synchronously with 300s timeout (wait for ALL results)
    const apifyUrl = apifyRunUrl(APIFY_ACTOR, "run-sync-get-dataset-items", APIFY_TOKEN, APIFY_SAFETY_CAP, { timeout: "300" });

    const response = await fetch(apifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(actorInput),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Apify error:", response.status, errorText);

      if (response.status === 402) {
        throw new Error("Apify credits exhausted. Please top up your Apify account.");
      }
      if (response.status === 429) {
        throw new Error("Rate limit exceeded. Please try again in a moment.");
      }
      throw new Error(`Apify API error: ${response.status}`);
    }

    const rawData = await response.json();
    console.log("Apify returned items:", rawData?.length);
    if (Array.isArray(rawData)) logApifyItemCapHit("analyze-trends", rawData.length, APIFY_SAFETY_CAP.maxItems);

    // Transform Apify results into our trend format
    const trends = Array.isArray(rawData)
      ? rawData.map((item: Record<string, unknown>, idx: number) => ({
          rank: idx + 1,
          hashtag: cleanTopicName((item.hashtag as string) || (item.name as string)) || "Unknown",
          industryName: (item.industryName as string) || industry || "General",
          videoCount: (item.videoCount as number) || 0,
          viewCount: (item.viewCount as number) || 0,
          isNew: (item.isNew as boolean) || (item.markedAsNew as boolean) || false,
          trendLink: (item.trendLink as string) || (item.link as string) || "",
        }))
      : [];

    return new Response(JSON.stringify({ trends }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching trends:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
