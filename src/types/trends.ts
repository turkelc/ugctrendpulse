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

export type TrendState = "new" | "rising" | "early" | "stable" | "saturated";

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
  relatedCreators: RelatedCreator[];
  topVideos: TrendVideo[];
  trendState?: TrendState;
  relatedTags?: string[];
  reasonEn?: string;
  reasonTr?: string;
}

export interface TrendFilters {
  country: string;
  period: string;
  industry: string;
  categoryFilters?: string[];
  platform: Platform;
  onlyNew?: boolean;
  stateFilters?: TrendState[];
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

export const PERIODS_TR = [
  { label: "Son 7 Gün", value: "7" },
  { label: "Son 14 Gün", value: "14" },
  { label: "Son 30 Gün", value: "30" },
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

export const TREND_STATE_CONFIG: Record<TrendState, { icon: string; labelEn: string; labelTr: string; color: string }> = {
  new: { icon: "flame", labelEn: "New", labelTr: "Yeni", color: "#A855F7" },
  rising: { icon: "rocket", labelEn: "Rising", labelTr: "Yükselen", color: "#FF6B00" },
  early: { icon: "sprout", labelEn: "Early", labelTr: "Erken", color: "#00D4FF" },
  stable: { icon: "sparkles", labelEn: "Stable", labelTr: "Stabil", color: "#0099FF" },
  saturated: { icon: "triangle-alert", labelEn: "Saturated", labelTr: "Kalabalık", color: "#FF3A3A" },
};
