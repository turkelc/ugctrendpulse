export interface RelatedCreator {
  avatar: string;
  nickName: string;
  profileUrl: string;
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

export interface TikTokTrend {
  rank: number;
  hashtag: string;
  industryName: string;
  videoCount: number;
  viewCount: number;
  isNew: boolean;
  trendLink: string;
  trendingHistogram: number[];
  relatedCreators: RelatedCreator[];
  topVideos: TrendVideo[];
}

export interface TrendFilters {
  country: string;
  period: string;
  industry: string;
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
