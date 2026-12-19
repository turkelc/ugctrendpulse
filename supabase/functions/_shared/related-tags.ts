// Related hashtags of a topic: co-occurrence over the topic's own stored videos.
// Pure functions, tested in src/test/relatedTags.test.ts.
import { cleanTopicName } from "./topic-name.ts";

/** Tags that say nothing about a topic. Compared after diacritic folding. */
const GENERIC_TAGS = new Set([
  "fyp", "fy", "fypage", "fypp", "foryou", "foryoupage", "fyppage", "viral", "trending", "trend", "trends",
  "explore", "explorepage", "reels", "reel", "shorts", "short", "tiktok", "capcut", "instagram", "youtube",
  "youtubeshorts", "ytshorts", "instareels", "reelsinstagram", "xyzbca", "xyzcba", "parati", "paravoce", "pourtoi",
  "kesfet", "kesfetteyiz", "kesfetbeni", "onecikar", "benionecikar", "onecikart", "tiktokturkiye", "edit", "video",
  "like", "follow", "repost", "share", "comment", "duet", "stitch", "cc", "ad", "greenscreen",
]);
const GENERIC_PREFIXES = ["fyp", "foryou", "viral", "trending", "kesfet", "kesvet", "explorepage", "reels", "capcut"];

const fold = (s: string) =>
  s.replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// The same tags come back thousands of times in one list build, so keys are remembered.
const keyCache = new Map<string, string>();
const genericCache = new Map<string, boolean>();

/** Comparison key: folded, letters and digits only ("GTA 6", "#gta6" and "gta_6" are the same). */
export function tagKey(s: string): string {
  let k = keyCache.get(s);
  if (k === undefined) {
    k = fold(s).replace(/[^\p{L}\p{N}]+/gu, "");
    if (keyCache.size > 200_000) keyCache.clear();
    keyCache.set(s, k);
  }
  return k;
}

/** A hashtag as shown: lowercase, no "#", letters/digits/underscore only. */
export function normalizeHashtag(raw: unknown): string | null {
  const s = cleanTopicName(
    String(raw ?? "").trim().replace(/^#+/, "").replace(/İ/g, "i").toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ""),
  );
  return s.length >= 2 && s.length <= 40 ? s : null;
}

/** A YouTube video tag: lowercase words, at most three of them. */
export function normalizePhraseTag(raw: unknown): string | null {
  const s = String(raw ?? "").replace(/^#+/, "").replace(/İ/g, "i").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (s.length < 2 || s.length > 30 || s.split(" ").length > 3) return null;
  return s;
}

/** Hashtags written inside a caption, title or description. */
export function extractHashtags(text: unknown): string[] {
  const out: string[] = [];
  for (const m of String(text ?? "").match(/#[\p{L}\p{N}_]+/gu) ?? []) {
    const t = normalizeHashtag(m);
    if (t) out.push(t);
  }
  return out;
}

export function isGenericTag(tag: string): boolean {
  const k = tagKey(tag);
  let g = genericCache.get(k);
  if (g === undefined) {
    g = !k || GENERIC_TAGS.has(k) || GENERIC_PREFIXES.some((p) => k.startsWith(p));
    if (genericCache.size > 200_000) genericCache.clear();
    genericCache.set(k, g);
  }
  return g;
}

export interface TaggedVideo { id: string; tags: Iterable<string> }

/**
 * The tags that appear next to a topic: counted once per video, without the
 * topic itself and generic tags, kept only when at least `minVideos` different
 * videos carry them, most frequent first.
 */
export function computeRelatedTags(
  topic: string,
  videos: TaggedVideo[],
  { minVideos = 2, max = 8 }: { minVideos?: number; max?: number } = {},
): string[] {
  const topicK = tagKey(topic);
  const seenVideos = new Set<string>();
  const counts = new Map<string, { tag: string; n: number }>();
  for (const v of videos) {
    if (!v?.id || seenVideos.has(v.id)) continue;
    seenVideos.add(v.id);
    const inVideo = new Set<string>();
    for (const tag of v.tags ?? []) {
      const k = tagKey(tag);
      if (!k || k === topicK || inVideo.has(k) || isGenericTag(tag)) continue;
      inVideo.add(k);
      const cur = counts.get(k);
      if (cur) cur.n++;
      else counts.set(k, { tag, n: 1 });
    }
  }
  return [...counts.entries()]
    .filter(([, c]) => c.n >= minVideos)
    .sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([, c]) => c.tag);
}
