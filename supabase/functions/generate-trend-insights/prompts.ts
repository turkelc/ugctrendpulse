// Prompts and answer schema of the Gemini steps in generate-trend-insights:
// the video-context step, then for topics it cannot explain the search step and its formatting step.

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

/** Context step: explain the topic from its own stored videos. No tools, structured answer. */
export function buildContextPrompt(e: PromptTopic, context: string[], monthYear: string): string {
  return `Topic: ${topicLabel(e)} (context only: seen on the trending list of ${platformName(e)} in ${countryName(e)}, ${monthYear}).

${e.platform === "youtube" ? "Titles and descriptions" : "Captions"} of ${context.length} popular videos for this topic:
${context.map((c, i) => `${i + 1}. ${c}`).join("\n")}

Explain why this topic is trending, from this context.

Rules:
- status=explained only when the videos reveal something useful that the topic name alone does not: a specific event, a recognisable format or challenge, or a specific kind of content people are making (for example, creators sharing tips on earning from TikTok LIVE).
- Merely restating the topic is NOT an explanation. If the answer amounts to "X is trending because videos show X", "X features X highlights", or a list of unrelated videos with no shared useful pattern, set status=unknown.
- status=unknown also when the context really does not explain the topic: the videos are unrelated to each other, or they carry only hashtags and filler with no recognisable subject.
- Use ONLY what the context says. Do not add dates, events or facts that are not in it, and do not guess from the topic name alone.
- trigger: the concrete event, format, challenge or content type in a few words, or an empty string when status=unknown.
- reason_en: 1-2 neutral, factual English sentences. Say what the videos are actually about; never write filler such as "users share content about it" or "creators use the hashtag". The same text is shown on every platform and in every country, so do NOT mention a platform or a country unless that is the subject itself.
- The sentence must start with the topic name, written as a plain name without "#" or quotation marks (e.g. "Don Toliver is trending because..."). Never write "The topic" or "The hashtag".
- Keep proper names from the context (programs, products, events) exactly as written.
- confidence: high when most videos agree on the subject, medium when some do, low when you are guessing.
- When status=unknown, set trigger and reason_en to empty strings and confidence to "low".

Answer only with a JSON object: {"status": "explained" | "unknown", "trigger": string, "reason_en": string, "confidence": "high" | "medium" | "low"}`;
}

/** Search step A: short plain question, answered with Google Search. No captions, no JSON. */
export function buildSearchPrompt(e: PromptTopic, monthYear: string): string {
  return `Why is ${topicLabel(e)} trending on ${platformName(e)} in ${countryName(e)} right now (${monthYear})? Answer in 2 sentences.`;
}

/** Search step B: turn step A's answer into the structured text. No tools. */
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
