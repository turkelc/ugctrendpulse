export type TrendMomentum = "hot" | "rising" | "stable" | "fading";

export interface ExamplePost {
  description: string;
  engagement: string;
  platform: string;
}

export interface PartnerCompany {
  name: string;
  industry: string;
  reason: string;
}

export interface Trend {
  title: string;
  description: string;
  platforms: string[];
  momentum: TrendMomentum;
  hashtags: string[];
  contentIdeas: string[];
  estimatedReach: string;
  examplePosts: ExamplePost[];
  potentialPartners: PartnerCompany[];
}

export interface TrendFilters {
  industry: string;
  location: string;
  ageGroup: string;
  platforms: string[];
}

export const INDUSTRIES = [
  "All Industries",
  "Fashion & Beauty",
  "Fitness & Wellness",
  "Food & Cooking",
  "Tech & Gaming",
  "Travel & Adventure",
  "Finance & Business",
  "Entertainment",
  "Education",
  "Parenting & Family",
  "Home & DIY",
  "Pets & Animals",
] as const;

export const LOCATIONS = [
  "Global",
  "United States",
  "United Kingdom",
  "Canada",
  "Australia",
  "Germany",
  "France",
  "Spain",
  "Brazil",
  "India",
  "Japan",
  "South Korea",
] as const;

export const AGE_GROUPS = [
  "All Ages",
  "13-17",
  "18-24",
  "25-34",
  "35-44",
  "45-54",
  "55+",
] as const;

export const PLATFORMS = [
  "TikTok",
  "Instagram",
  "YouTube",
  "Twitter",
] as const;