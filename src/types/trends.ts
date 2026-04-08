export interface RelatedCreator {
  avatar: string;
  nickName: string;
  profileUrl: string;
}

export interface RelatedVideo {
  video_id: string;
  title: string;
  thumbnail_url: string;
  url: string;
  channel_title?: string;
  channel_url?: string;
  avatar?: string;
  nickName?: string;
  profileUrl?: string;
}

export interface TrendVideo {
  id: string;
  url: string;
  desc: string;
  cover: string;
  author: string;
  plays: number;
  likes: number;
}

export type Platform = "tiktok" | "youtube" | "instagram" | "all";

export interface RankHistoryPoint {
  date: string;
  rank: number;
}

export interface PlatformTrend {
  rank: number;
  platform: string;
  topic: string;
  category: string;
  videoCount: number;
  viewCount: number;
  engagementCount: number;
  isNew: boolean;
  sourceUrl: string;
  trendingHistogram: number[];
  rankHistory: RankHistoryPoint[];
  relatedVideos: RelatedVideo[];
  // TikTok-specific
  relatedCreators: RelatedCreator[];
  topVideos: TrendVideo[];
}

export interface TrendFilters {
  country: string;
  period: string;
  industry: string;
  platform: Platform;
  onlyNew?: boolean;
}

export const COUNTRIES = [
  "United States",
  "Turkey",
  "Israel",
  "United Kingdom",
  "Germany",
] as const;

export const PERIODS = [
  { label: "Last 7 Days", value: "7" },
  { label: "Last 14 Days", value: "14" },
  { label: "Last 30 Days", value: "30" },
] as const;

export const INDUSTRIES = [
  "All Industries",
  "Games",
  "Food & Drink",
  "Sports & Outdoor",
  "News & Entertainment",
  "Beauty & Personal Care",
  "Fashion & Apparel",
] as const;

// Keep for backward compat
export type TikTokTrend = PlatformTrend;
