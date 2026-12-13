import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PlatformTrend, TrendFilters, Platform, RelatedCreator } from "@/types/trends";
import { assignTrendStates } from "@/lib/trendState";
import { orderTrendsForList } from "@/lib/trendOrder";
import { isHiddenTopic } from "@/lib/hiddenTopics";

const COUNTRY_MAP: Record<string, string> = {
  "United States": "US",
  Turkey: "TR",
  Israel: "IL",
  "United Kingdom": "GB",
  Germany: "DE",
};

const SCRIPT_RULES = [
  { pattern: /\p{Script=Cyrillic}/u, allowedCountries: new Set(["RU", "UA", "BY", "KZ"]) },
  {
    pattern: /\p{Script=Arabic}/u,
    allowedCountries: new Set([
      "SA",
      "AE",
      "EG",
      "IR",
      "IQ",
      "JO",
      "LB",
      "MA",
      "DZ",
      "TN",
      "QA",
      "KW",
      "OM",
      "BH",
      "YE",
      "SY",
      "PS",
    ]),
  },
  { pattern: /\p{Script=Hebrew}/u, allowedCountries: new Set(["IL"]) },
] as const;

const isTopicAllowedForCountry = (topic: unknown, countryCode: string) => {
  if (typeof topic !== "string" || !topic.trim()) return false;
  return SCRIPT_RULES.every(
    ({ pattern, allowedCountries }) => !pattern.test(topic) || allowedCountries.has(countryCode),
  );
};

// Frontend keyword blacklist - exact matches
const FRONTEND_BLACKLIST_EXACT = new Set([
  "kesfet",
  "viral",
  "trend",
  "trends",
  "trending",
  "keşfet",
  "keşfetteyiz",
  "kesfetteyiz",
  "sondakika",
  "okul",
  "kahramanmaraş",
  "şanlıurfa",
  "dilanpolat",
]);

// Prefix blacklist - block any keyword starting with these
const FRONTEND_BLACKLIST_PREFIXES = [
  "keşfet",
  "kesfet",
  "viral",
  "trend",
  "comedy",
  "gundem",
  "klip",
  "yorum",
  "komedi",
  "gündem",
  "gündeme",
  "kesif",
  "keşif",
  "block",
  "interesting",
  "amazing",
  "awesome",
  "incredible",
  "funny",
  "cute",
  "cool",
  "best",
  "new",
  "latest",
  "official",
  "video",
  "watch",
  "see",
  "look",
  "izle",
  "fyp",
  "reels",
  "reel",
  "yzfr",
  "mt07",
  "siverek",
  "ogretmen",
  "öğretmen",
  "polis",
  "delikanlı",
  "delikanlı",
  "adalet",
  "tunceli",
  "kısa",
  "kisa",
  "magazin",
  "aksiyon",
  "caps",
  "ekip",
  "yaratıcı",
  "yaratici",
  "kaza",
  "absurd",
  "absürd",
  "yol",
  "eğitici",
  "egitici",
  "kablosuz",
  "hayat",
  "teknik",
  "macera",
  "değişimi",
  "degisimi",
  "şaşırtıcı",
  "sasirtici",
  "sesi",
  "müziği",
  "muzigi",
  "taktik",
  "kaçış",
  "kacis",
  "egitimdesiddetehayir",
  "eğitimdeşiddetehayır",
  "askerlik",
  "destek",
  "sondakika",
  "son dakika",
];

// Only allow Latin + Turkish characters
const LATIN_TURKISH_ONLY = /^[a-zA-ZğüşıöçĞÜŞİÖÇ0-9\s\-_]+$/;

// Category names to block as keywords
const CATEGORY_NAME_BLACKLIST = new Set([
  "girisimcilik",
  "girişimcilik",
  "muhendislik",
  "mühendislik",
  "egitim",
  "eğitim",
  "teknoloji",
  "spor",
  "muzik",
  "müzik",
  "moda",
  "yemek",
  "seyahat",
  "eğlence",
  "eglence",
  "güzellik",
  "guzellik",
  "oyun",
  "film",
  "dizi",
  "haber",
  "saglik",
  "sağlık",
]);

function normalizeTurkish(s: string): string {
  return s
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ç/g, "c")
    .replace(/Ö/g, "O")
    .replace(/Ü/g, "U")
    .replace(/Ş/g, "S")
    .replace(/Ğ/g, "G")
    .replace(/İ/g, "I")
    .replace(/Ç/g, "C");
}

// Check if n-gram has repeated words (e.g. "minecraft animasyon minecraft")
function hasRepeatedWords(topic: string): boolean {
  const words = topic.toLocaleLowerCase("tr-TR").trim().split(/\s+/);
  if (words.length < 2) return false;
  const seen = new Set<string>();
  for (const w of words) {
    const nw = normalizeTurkish(w);
    if (seen.has(nw)) return true;
    seen.add(nw);
  }
  return false;
}

function isBlacklistedKeyword(topic: string, dynamicBlacklist?: Set<string>): boolean {
  const lower = topic.toLocaleLowerCase("tr-TR").trim();
  const normalized = normalizeTurkish(lower);

  // Exact match
  if (FRONTEND_BLACKLIST_EXACT.has(lower) || FRONTEND_BLACKLIST_EXACT.has(normalized)) return true;

  // Prefix match
  for (const prefix of FRONTEND_BLACKLIST_PREFIXES) {
    const normPrefix = normalizeTurkish(prefix);
    if (lower.startsWith(prefix) || normalized.startsWith(normPrefix)) return true;
  }

  // Category name match
  if (CATEGORY_NAME_BLACKLIST.has(lower) || CATEGORY_NAME_BLACKLIST.has(normalized)) return true;

  // Repeated words in n-gram
  if (hasRepeatedWords(topic)) return true;

  // Non-Latin/Turkish characters (Cyrillic, Arabic, etc.)
  if (!LATIN_TURKISH_ONLY.test(lower)) return true;

  // Dynamic blacklist from DB
  if (dynamicBlacklist && (dynamicBlacklist.has(lower) || dynamicBlacklist.has(normalized))) return true;

  return false;
}

const normalizeTrendingHistogram = (histogram: unknown): number[] => {
  if (!Array.isArray(histogram)) return [];
  return histogram
    .map((item) => {
      if (typeof item === "number") return item;
      if (item && typeof item === "object" && "value" in item && typeof (item as any).value === "number")
        return (item as any).value;
      return null;
    })
    .filter((v): v is number => v !== null);
};

export function useTrends() {
  const [trends, setTrends] = useState<PlatformTrend[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const dynamicBlacklistRef = useRef<Set<string>>(new Set());
  const blacklistFetched = useRef(false);

  // Fetch dynamic blacklist from DB once
  useEffect(() => {
    if (blacklistFetched.current) return;
    blacklistFetched.current = true;

    const fetchBlacklist = async () => {
      const set = new Set<string>();

      // Fetch from instagram_trends
      const { data: igData } = await supabase.from("instagram_trends").select("keyword");
      if (igData) {
        for (const row of igData) {
          if (row.keyword) {
            const lower = row.keyword.toLocaleLowerCase("tr-TR").trim();
            set.add(lower);
            set.add(normalizeTurkish(lower));
          }
        }
      }

      // Fetch unique hashtag_topic from instagram_reels
      const { data: reelData } = await supabase.from("instagram_reels").select("hashtag_topic");
      if (reelData) {
        for (const row of reelData) {
          if (row.hashtag_topic) {
            const lower = row.hashtag_topic.toLocaleLowerCase("tr-TR").trim();
            set.add(lower);
            set.add(normalizeTurkish(lower));
          }
        }
      }

      dynamicBlacklistRef.current = set;
    };

    fetchBlacklist();
  }, []);

  // Merge map: categories that should be shown as a single entry
  const CATEGORY_MERGE: Record<string, string> = {
    Travel: "Travel & Events",
  };

  const fetchCategories = async (countryCode: string, platform: Platform, period?: string) => {
    const days = period ? parseInt(period, 10) : undefined;
    let query = supabase.from("platform_trends").select("category").eq("country_code", countryCode);
    if (platform !== "all") query = query.eq("platform", platform);
    if (days) query = query.eq("period", days);
    const { data } = await query;
    if (data) {
      const unique = [
        ...new Set(
          data
            .map((r) => r.category)
            .filter(Boolean)
            .map((c) => CATEGORY_MERGE[c!] || c!),
        ),
      ] as string[];
      unique.sort();
      setCategories(unique);
    }
  };

  const mapRow = (row: any): PlatformTrend => {
    const relatedEntries = Array.isArray(row.related_videos) ? (row.related_videos as any[]) : [];
    const isTikTokVideoEntry = (entry: any) => typeof entry?.url === "string" && entry.url.includes("/video/");

    const relatedVideos = relatedEntries
      .filter((entry) =>
        row.platform !== "tiktok" ||
        isTikTokVideoEntry(entry) ||
        // Creator-fallback entries (no video URL) still carry a thumbnail/avatar worth showing
        Boolean(entry?.thumbnail_url || entry?.avatar || entry?.cover)
      )
      .map((v: any) => ({
        video_id: v.video_id ?? v.id ?? "",
        title: v.title ?? v.desc ?? "",
        thumbnail_url: v.thumbnail_url ?? v.cover ?? v.avatar ?? "",
        url: v.url ?? "",
        channel_title: v.channel_title ?? v.author ?? v.nickName ?? "",
        channel_url: v.channel_url ?? v.profileUrl ?? "",
        avatar: v.avatar ?? "",
        nickName: v.nickName ?? v.channel_title ?? v.author ?? "",
        profileUrl: v.profileUrl ?? v.channel_url ?? v.url ?? "",
      }));

    const relatedCreators = (() => {
      if (row.platform === "tiktok") {
        // TikTok: extract unique authors from video entries
        const authorMap = new Map<string, RelatedCreator>();
        for (const entry of relatedEntries) {
          const author = entry.nickName || entry.author || entry.channel_title || "";
          if (author && !authorMap.has(author)) {
            authorMap.set(author, {
              avatar: entry.avatar || entry.thumbnail_url || entry.cover || "",
              nickName: author,
              profileUrl: entry.profileUrl || entry.channel_url || entry.url || "",
            });
          }
        }
        // Also include non-video creator entries
        for (const entry of relatedEntries) {
          if (!isTikTokVideoEntry(entry) && (entry.avatar || entry.profileUrl || entry.nickName)) {
            const name = entry.nickName || entry.channel_title || entry.author || "";
            if (name && !authorMap.has(name)) {
              authorMap.set(name, {
                avatar: entry.avatar || "",
                nickName: name,
                profileUrl: entry.profileUrl || "",
              });
            }
          }
        }
        return Array.from(authorMap.values());
      }
      if (row.platform === "instagram") {
        // Instagram: extract unique usernames from related_videos
        const userMap = new Map<string, RelatedCreator>();
        for (const entry of relatedEntries) {
          const username = entry.username || "";
          if (username && !userMap.has(username)) {
            userMap.set(username, {
              avatar: "",
              nickName: username,
              profileUrl: `https://www.instagram.com/${username}/`,
            });
          }
        }
        return Array.from(userMap.values());
      }
      return [];
    })();

    return {
      rank: row.rank ?? 0,
      platform: row.platform ?? "tiktok",
      topic: row.topic ?? "",
      category: row.category ?? "General",
      videoCount: row.video_count ?? 0,
      viewCount: Number(row.view_count ?? 0),
      engagementCount: Number(row.engagement_count ?? 0),
      isNew: row.is_new ?? false,
      sourceUrl: row.source_url ?? "",
      trendingHistogram: normalizeTrendingHistogram(row.trending_histogram),
      rankHistory: [],
      relatedVideos,
      relatedCreators,
      topVideos: [],
      relatedTags: Array.isArray(row.related_tags)
        ? (row.related_tags as string[]).filter(
            (t) => t.length >= 3 && LATIN_TURKISH_ONLY.test(t) && !isBlacklistedKeyword(t),
          )
        : [],
    };
  };

  const getLatestPlatformFetchDate = async (
    platform: "youtube" | "instagram" | "tiktok",
    countryCode: string,
    period: number,
  ): Promise<string | null> => {
    const { data } = await supabase
      .from("platform_trends")
      .select("fetch_date")
      .eq("platform", platform)
      .eq("country_code", countryCode)
      .eq("period", period)
      .order("fetch_date", { ascending: false })
      .limit(1);
    return data?.[0]?.fetch_date ?? null;
  };

  const buildLatestPlatformQuery = (
    platform: "youtube" | "instagram" | "tiktok",
    countryCode: string,
    days: number,
    fetchDate: string,
    industry?: string,
  ) => {
    let q = supabase
      .from("platform_trends")
      .select("*")
      .eq("platform", platform)
      .eq("country_code", countryCode)
      .eq("period", days)
      .eq("fetch_date", fetchDate)
      .order("rank", { ascending: true })
      .limit(200);
    if (industry && industry !== "All Industries" && industry !== "All Categories") {
      // Also match merged categories (e.g. "Travel & Events" should also get "Travel")
      const mergedFrom = Object.entries(CATEGORY_MERGE)
        .filter(([, v]) => v === industry)
        .map(([k]) => k);
      q = q.in("category", [industry, ...mergedFrom]);
    }
    return q;
  };

  const fetchRankHistory = async (
    topics: string[],
    countryCode: string,
    period: number,
    platform?: string,
    industry?: string,
  ): Promise<Map<string, { date: string; rank: number }[]>> => {
    const result = new Map<string, { date: string; rank: number }[]>();
    if (topics.length === 0) return result;

    const isAllCategories = !industry || industry === "All Industries" || industry === "All Categories";
    const categoryFilter: string[] | null = isAllCategories
      ? null
      : (() => {
          const mergedFrom = Object.entries(CATEGORY_MERGE)
            .filter(([, v]) => v === industry)
            .map(([k]) => k);
          return [industry!, ...mergedFrom];
        })();

    let offset = 0;
    const allRows: any[] = [];
    while (true) {
      let q = supabase
        .from("platform_trends")
        .select("topic, fetch_date, rank, platform, category")
        .eq("country_code", countryCode)
        .eq("period", period)
        .in("topic", topics)
        .order("fetch_date", { ascending: true })
        .range(offset, offset + 999);
      if (platform) q = q.eq("platform", platform);
      if (categoryFilter) q = q.in("category", categoryFilter);
      const { data, error } = await q;
      if (error || !data || data.length === 0) break;
      allRows.push(...data);
      offset += 1000;
      if (data.length < 1000) break;
    }

    // Group by platform::topic::date, then pick the lowest rank per date
    // (when All Categories is selected, multiple rows per date exist — one per category)
    const dateGroup = new Map<string, Map<string, number>>(); // key -> (date -> minRank)
    for (const row of allRows) {
      const key = `${row.platform}::${row.topic}`;
      if (!dateGroup.has(key)) dateGroup.set(key, new Map());
      const dateMap = dateGroup.get(key)!;
      const rank = row.rank ?? 0;
      if (rank <= 0) continue;
      const existing = dateMap.get(row.fetch_date);
      if (existing === undefined || rank < existing) {
        dateMap.set(row.fetch_date, rank);
      }
    }

    for (const [key, dateMap] of dateGroup) {
      const arr = [...dateMap.entries()]
        .map(([date, rank]) => ({ date, rank }))
        .sort((a, b) => a.date.localeCompare(b.date));
      // Period filter is based on number of distinct fetch_dates with data,
      // not calendar days. Keep only the most recent `period` distinct dates.
      const trimmed = arr.length > period ? arr.slice(arr.length - period) : arr;
      result.set(key, trimmed);
    }

    return result;
  };

  const analyzeTrends = async (filters: TrendFilters) => {
    setIsLoading(true);
    setError(null);

    try {
      const countryCode = COUNTRY_MAP[filters.country] || "US";
      const days = parseInt(filters.period, 10);

      if (filters.platform === "all") {
        const [ytFetchDate, ttFetchDate, igFetchDate] = await Promise.all([
          getLatestPlatformFetchDate("youtube", countryCode, days),
          getLatestPlatformFetchDate("tiktok", countryCode, days),
          getLatestPlatformFetchDate("instagram", countryCode, days),
        ]);

        const ytPromise = ytFetchDate
          ? buildLatestPlatformQuery("youtube", countryCode, days, ytFetchDate, filters.industry)
          : Promise.resolve({ data: [] as any[], error: null });

        const ttPromise = ttFetchDate
          ? buildLatestPlatformQuery("tiktok", countryCode, days, ttFetchDate, filters.industry)
          : Promise.resolve({ data: [] as any[], error: null });

        const igPromise = igFetchDate
          ? buildLatestPlatformQuery("instagram", countryCode, days, igFetchDate, filters.industry)
          : Promise.resolve({ data: [] as any[], error: null });

        const [ytRes, ttRes, igRes] = await Promise.all([ytPromise, ttPromise, igPromise]);

        if (ytRes.error) throw new Error(ytRes.error.message);
        if (ttRes.error) throw new Error(ttRes.error.message);
        if (igRes.error) throw new Error(igRes.error.message);

        const combined = [...(ytRes.data || []), ...(ttRes.data || []), ...(igRes.data || [])];
        await processRows(combined, filters, countryCode);
        return;
      }

      if (
        filters.platform === "youtube" ||
        filters.platform === "instagram" ||
        filters.platform === "tiktok"
      ) {
        const latestFetchDate = await getLatestPlatformFetchDate(filters.platform, countryCode, days);
        if (!latestFetchDate) {
          setTrends([]);
          setError(`No ${filters.platform} trends found for this selection.`);
          return;
        }
        const { data, error: dbError } = await buildLatestPlatformQuery(
          filters.platform,
          countryCode,
          days,
          latestFetchDate,
          filters.industry,
        );
        if (dbError) throw new Error(dbError.message);
        await processRows(data, filters, countryCode);
        return;
      }

      let query = supabase
        .from("platform_trends")
        .select("*")
        .eq("platform", filters.platform)
        .eq("country_code", countryCode)
        .eq("period", days)
        .order("rank", { ascending: true })
        .limit(200);

      if (filters.industry && filters.industry !== "All Industries" && filters.industry !== "All Categories") {
        const mergedFrom = Object.entries(CATEGORY_MERGE)
          .filter(([, v]) => v === filters.industry)
          .map(([k]) => k);
        query = query.in("category", [filters.industry, ...mergedFrom]);
      }

      const { data, error: dbError } = await query;
      if (dbError) throw new Error(dbError.message);
      await processRows(data, filters, countryCode);
    } catch (err) {
      console.error("Error fetching trends:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch trends");
      setTrends([]);
    } finally {
      setIsLoading(false);
    }
  };

  const processRows = async (data: any[] | null, filters: TrendFilters, countryCode: string) => {
    let rows = data;
    if (!rows || rows.length === 0) {
      setTrends([]);
      setError("No trends found for this selection.");
      return;
    }

    rows = rows.filter((row) => {
      if (row.country_code !== countryCode) return false;
      if (filters.platform !== "all" && row.platform !== filters.platform) return false;
      if (row.platform === "tiktok" && !isTopicAllowedForCountry(row.topic, row.country_code ?? countryCode))
        return false;
      if (isHiddenTopic(row.platform, row.topic)) return false;
      // Frontend blacklist
      if (isBlacklistedKeyword(row.topic, dynamicBlacklistRef.current)) return false;
      // Filter keywords shorter than 3 characters
      if (typeof row.topic === "string" && row.topic.trim().length < 3) return false;
      return true;
    });

    if (rows.length === 0) {
      setTrends([]);
      setError("No trends found for this selection.");
      return;
    }

    let mapped = rows.map(mapRow);
    const isAllCategories =
      !filters.industry || filters.industry === "All Industries" || filters.industry === "All Categories";

    if (isAllCategories) {
      const deduped = new Map<string, PlatformTrend>();
      for (const trend of mapped) {
        const key = `${trend.platform}::${trend.topic.toLocaleLowerCase("tr-TR").trim()}`;
        const existing = deduped.get(key);
        if (
          !existing ||
          trend.rank < existing.rank ||
          (trend.rank === existing.rank && trend.viewCount > existing.viewCount)
        ) {
          deduped.set(key, trend);
        }
      }
      mapped = orderTrendsForList(Array.from(deduped.values()), filters.platform);
    }

    if (filters.onlyNew) {
      mapped = mapped.filter((t) => t.isNew);
    }

    mapped = mapped.map((t, i) => ({ ...t, rank: i + 1 }));
    mapped = mapped.slice(0, 50);

    // Fetch rank history for all topics (for trend state calculation)
    const days = parseInt(filters.period, 10);
    const allTopics = mapped.map((t) => t.topic);
    if (allTopics.length > 0) {
      const historyMap = await fetchRankHistory(allTopics, countryCode, days, undefined, filters.industry);
      mapped = mapped.map((t) => {
        const key = `${t.platform}::${t.topic}`;
        if (historyMap.has(key)) {
          return { ...t, rankHistory: historyMap.get(key)! };
        }
        return t;
      });
    }

    // Assign trend states
    mapped = assignTrendStates(mapped);

    // Apply state filters
    const stateFilters = filters.stateFilters || [];
    if (stateFilters.length > 0) {
      mapped = mapped.filter((t) => t.trendState && stateFilters.includes(t.trendState));
    }

    // Merge today's topic_insights (reason_en / reason_tr) into the visible trends
    if (mapped.length > 0) {
      // Build normalized topic set for lookup (Turkish chars folded to ASCII)
      const normalizeTopic = (s: string) =>
        normalizeTurkish((s || "").toLocaleLowerCase("tr-TR")).trim();
      const { data: insightRows } = await supabase
        .from("topic_insights")
        .select("topic, platform, country_code, reason_en, reason_tr, date")
        .order("date", { ascending: false });
      if (insightRows && insightRows.length > 0) {
        // Build two maps: country-specific and country-agnostic fallback.
        // Rows are sorted date DESC, so first occurrence per key is the most recent.
        const countryInsightMap = new Map<string, { en: string | null; tr: string | null }>();
        const fallbackInsightMap = new Map<string, { en: string | null; tr: string | null }>();
        for (const row of insightRows) {
          const baseKey = normalizeTopic(row.topic);
          if (row.country_code === countryCode) {
            const ckey = `${row.country_code}::${baseKey}`;
            if (!countryInsightMap.has(ckey)) {
              countryInsightMap.set(ckey, { en: row.reason_en, tr: row.reason_tr });
            }
          }
          if (!fallbackInsightMap.has(baseKey)) {
            fallbackInsightMap.set(baseKey, { en: row.reason_en, tr: row.reason_tr });
          }
        }
        mapped = mapped.map((t) => {
          const baseKey = normalizeTopic(t.topic);
          const found =
            countryInsightMap.get(`${countryCode}::${baseKey}`) ?? fallbackInsightMap.get(baseKey);
          if (!found) return t;
          return {
            ...t,
            reasonEn: found.en ?? undefined,
            reasonTr: found.tr ?? undefined,
          };
        });
      }
    }

    setTrends(mapped);
  };

  return { trends, isLoading, error, analyzeTrends, categories, fetchCategories };
}
