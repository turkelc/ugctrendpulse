// Prompts and answer schema of the two Gemini steps in generate-trend-insights.

export interface PromptTopic { topic: string; platform: string; country_code: string }

export const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["explained", "unknown"] },
    trigger: { type: "string" },
    reason_en: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
  required: ["status", "trigger", "reason_en", "confidence"],
};

const PLATFORM_NAMES: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
const platformName = (e: PromptTopic) => PLATFORM_NAMES[e.platform] ?? e.platform;
const countryName = (e: PromptTopic) => (e.country_code === "TR" ? "Turkey" : "the United States");
const topicLabel = (e: PromptTopic) => (e.platform === "youtube" ? `"${e.topic}"` : `#${e.topic}`);

/** Step A: short plain question, answered with Google Search. No captions, no JSON. */
export function buildSearchPrompt(e: PromptTopic, monthYear: string): string {
  return `Why is ${topicLabel(e)} trending on ${platformName(e)} in ${countryName(e)} right now (${monthYear})? Answer in 2 sentences.`;
}

/** Step B: turn step A's answer into the structured text. No tools. */
export function buildFormatPrompt(e: PromptTopic, searchAnswer: string, urls: string[], captions: string[]): string {
  const captionBlock = captions.length
    ? captions.map((c, i) => `${i + 1}. ${c}`).join("\n")
    : "(no captions available)";
  return `Topic: ${topicLabel(e)} (context only: seen on the trending list of ${platformName(e)} in ${countryName(e)}).

Search answer:
${searchAnswer}

Sources of the search answer:
${urls.length ? urls.join("\n") : "(none listed)"}

${e.platform === "youtube" ? "Titles" : "Captions"} of popular videos for this topic:
${captionBlock}

Rules:
- status=explained ONLY if the search answer names a specific, recent trigger: a named event, release, person's action, product launch, campaign, match, or viral video/meme, ideally with a date. If it only describes the topic in general terms (e.g. "popular city", "users share content", "fans discuss", "seasonal interest", "creators use the hashtag"), status=unknown.
- Recurring things (a sports season, year-end recaps, holidays, a weekly show) are NOT triggers unless a specific named match, result, episode or announcement is given.
- trigger: the specific event in a few words (with its date if known), or an empty string when there is none.
- reason_en: 1-2 neutral, factual English sentences explaining why this topic is trending, using ONLY facts from the search answer. The same text is shown on every platform and in every country, so do NOT mention a platform or a country unless that is the trigger itself. Write "GTA 6 is trending because..." and not "#gta6 is trending on TikTok in Turkey because...".
- The sentence must start with the topic name (e.g. "Don Toliver is trending because..."). Never write "The topic" or "The hashtag".
- Keep proper names from the search answer (programs, products, events) exactly as written.
- If the search answer is vague or contradicts the captions, status=unknown.
- When status=unknown, set trigger and reason_en to empty strings and confidence to "low".

Answer only with a JSON object: {"status": "explained" | "unknown", "trigger": string, "reason_en": string, "confidence": "high" | "medium" | "low"}`;
}
