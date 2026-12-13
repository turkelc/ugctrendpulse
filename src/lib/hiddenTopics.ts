// Hashtags the owner asked to keep off every list. Not for news or tragedy topics.
// TikTok's paid LIVE programme tags and tags with no identifiable trend behind them.
const HIDDEN_TIKTOK_TOPICS = new Set(["justgolive", "sidehustlelive", "shopwithconfidence", "highhopes"]);

export function isHiddenTopic(platform: string, topic: string): boolean {
  if (platform !== "tiktok" || typeof topic !== "string") return false;
  return HIDDEN_TIKTOK_TOPICS.has(topic.trim().replace(/^#/, "").toLowerCase());
}
