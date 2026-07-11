import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { TrendFilters } from "@/components/TrendFilters";
import { TrendGrid } from "@/components/TrendGrid";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { EmailSignupDialog } from "@/components/EmailSignupDialog";
import { useI18n } from "@/i18n/I18nContext";
import { useIsMobile } from "@/hooks/use-mobile";
import type { TrendFilters as TrendFiltersType, PlatformTrend } from "@/types/trends";
import { Instagram, Menu, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";
import { supabase } from "@/integrations/supabase/client";

const DIZI_TOPICS = ["altıüstüistanbul", "muhtemelaşk", "daha17"];

const HARDCODED_TIKTOK_VIDEOS: Record<string, string[]> = {
  daha17: [
    "https://www.tiktok.com/@kanald/video/7659426661062020369",
    "https://www.tiktok.com/@daha.17172/video/7658316123816971541",
    "https://www.tiktok.com/@7le_00/video/7660982647119727879",
  ],
  altıüstüistanbul: [
    "https://www.tiktok.com/@rahimcankkapkap/video/7657276378127125778",
    "https://www.tiktok.com/@amoremyy/video/7661010282977840391",
    "https://www.tiktok.com/@danitalkstv/video/7660679818391866654",
  ],
  muhtemelaşk: [
    "https://www.tiktok.com/@nilsu2168/video/7656364404316949778",
    "https://www.tiktok.com/@turkishseriess51/video/7660830933158726933",
    "https://www.tiktok.com/@zeynepeylulummm/video/7654547586489142549",
  ],
};

async function fetchTikTokThumbs(urls: string[]): Promise<{ video_id: string; url: string; thumbnail_url: string; title: string; nickName: string; avatar: string }[]> {
  const results = await Promise.all(
    urls.map(async (u) => {
      const videoId = u.match(/\/video\/(\d+)/)?.[1] ?? u;
      try {
        const r = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(u)}`);
        if (!r.ok) return { video_id: videoId, url: u, thumbnail_url: "", title: "", nickName: "", avatar: "" };
        const j = await r.json();
        return {
          video_id: videoId,
          url: u,
          thumbnail_url: j.thumbnail_url ?? "",
          title: j.title ?? "",
          nickName: j.author_name ?? "",
          avatar: "",
        };
      } catch {
        return { video_id: videoId, url: u, thumbnail_url: "", title: "", nickName: "", avatar: "" };
      }
    })
  );
  return results;
}

const defaultFilters: TrendFiltersType = {
  country: "Turkey",
  period: "7",
  industry: "All Categories",
  platform: "instagram",
};

export default function DiziTrendleri() {
  const { t, locale } = useI18n();
  const [filters, setFilters] = useState<TrendFiltersType>(defaultFilters);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const isMobile = useIsMobile();
  const [signupOpen, setSignupOpen] = useState(false);
  const [trends, setTrends] = useState<PlatformTrend[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      // Fetch all instagram rows for the 3 curated topics (any period, TR).
      // The topic list itself is the filter — no date/period restriction here
      // because e.g. daha17 has no 7-day instagram row.
      const { data: rows } = await supabase
        .from("platform_trends")
        .select("*")
        .eq("country_code", "TR")
        .eq("platform", "instagram")
        .in("topic", DIZI_TOPICS)
        .order("fetch_date", { ascending: false });

      // Fetch TikTok oEmbed thumbnails for the hardcoded video URLs (mockup).
      const tiktokVideosByTopic = new Map<string, any[]>();
      await Promise.all(
        DIZI_TOPICS.map(async (topic) => {
          const urls = HARDCODED_TIKTOK_VIDEOS[topic] ?? [];
          const thumbs = await fetchTikTokThumbs(urls);
          tiktokVideosByTopic.set(topic, thumbs);
        })
      );

      const { data: insights } = await supabase
        .from("topic_insights")
        .select("topic, reason_en, reason_tr")
        .eq("country_code", "TR")
        .in("topic", DIZI_TOPICS);

      const insightMap: Record<string, { en?: string; tr?: string }> = {};
      for (const i of insights ?? []) {
        if (!insightMap[i.topic]) insightMap[i.topic] = { en: i.reason_en ?? undefined, tr: i.reason_tr ?? undefined };
      }

      // Pick latest row per topic; build rankHistory from same-period rows.
      const latest = new Map<string, any>();
      for (const r of rows ?? []) {
        if (!latest.has(r.topic)) latest.set(r.topic, r);
      }
      const historyByTopic = new Map<string, { date: string; rank: number }[]>();
      for (const r of rows ?? []) {
        const top = latest.get(r.topic);
        if (!top || r.period !== top.period) continue;
        const arr = historyByTopic.get(r.topic) ?? [];
        arr.push({ date: r.fetch_date, rank: r.rank });
        historyByTopic.set(r.topic, arr);
      }

      const built: PlatformTrend[] = DIZI_TOPICS
        .map((topic, idx) => {
          const row = latest.get(topic);
          if (!row) return null;
          const history = (historyByTopic.get(topic) ?? [])
            .sort((a, b) => a.date.localeCompare(b.date));
          const ins = insightMap[topic] ?? {};
          const tiktokVideos = tiktokVideosByTopic.get(topic) ?? [];
          const trend: PlatformTrend & { displayPlatform?: string; viewPlatform?: string; viewUrl?: string; viewLabel?: string } = {
            rank: idx + 1,
            platform: row.platform ?? "instagram",
            topic,
            category: row.category ?? "Entertainment",
            videoCount: row.video_count ?? 0,
            viewCount: Number(row.view_count ?? 0),
            engagementCount: Number(row.engagement_count ?? 0),
            isNew: row.is_new ?? false,
            sourceUrl: tiktokVideos[0]?.url ?? row.source_url ?? "",
            trendingHistogram: Array.isArray(row.trending_histogram) ? row.trending_histogram : [],
            rankHistory: history,
            relatedVideos: tiktokVideos,
            relatedCreators: [],
            topVideos: [],
            trendState: (row.trend_state as any) ?? undefined,
            relatedTags: Array.isArray(row.related_tags) ? row.related_tags : [],
            reasonEn: ins.en,
            reasonTr: ins.tr,
          };
          (trend as any).displayPlatform = "tiktok";
          (trend as any).viewPlatform = "tiktok";
          (trend as any).viewUrl = tiktokVideos[0]?.url ?? "https://www.tiktok.com";
          (trend as any).viewLabel = "TikTok'ta Gör";
          (trend as any).compact = true;
          return trend;
        })
        .filter(Boolean) as PlatformTrend[];

      if (!cancelled) {
        setTrends(built);
        setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex h-16 items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src={trendzoneLogo} alt="TrendZone" className="h-7 shrink-0" style={{ width: "auto" }} />
            <span className="font-display text-xl font-bold text-gradient truncate">{t("header.title")}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link to="/how-to-use" className="hidden sm:inline text-sm text-foreground hover:text-primary transition-colors whitespace-nowrap">
              {t("nav.howToUse")}
            </Link>
            <Link to="/blog" className="hidden sm:inline text-sm text-foreground hover:text-primary transition-colors whitespace-nowrap">
              {t("nav.blog")}
            </Link>
            <a href="https://www.instagram.com/trendzone_me/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <Instagram className="h-4 w-4" />
              <span className="hidden sm:inline">{locale === "tr" ? "Bizi takip et" : "Follow us"}</span>
            </a>
            <button onClick={() => setSignupOpen(true)} className="flex items-center gap-1.5 text-sm text-primary hover:opacity-80 transition-opacity">
              <Mail className="h-4 w-4" />
              <span className="hidden sm:inline">{locale === "tr" ? "Abone ol" : "Subscribe"}</span>
            </button>
            <LanguageSwitcher />
            <DropdownMenu>
              <DropdownMenuTrigger asChild className="sm:hidden">
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link to="/how-to-use">{t("nav.howToUse")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/blog">{t("nav.blog")}</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="container px-4 py-3 sm:py-8 space-y-4 sm:space-y-8 max-w-full">
        <section className="rounded-xl border border-border/50 bg-card/50 p-3 sm:p-6 space-y-4 sm:space-y-6">
          <div
            className="cursor-pointer sm:cursor-default"
            onClick={() => {
              if (isMobile) setFiltersExpanded((v) => !v);
            }}
          >
            <TrendFilters
              filters={filters}
              onFiltersChange={setFilters}
              categories={[]}
              isExpanded={filtersExpanded}
              onToggleExpanded={setFiltersExpanded}
              hidePlatform
            />
          </div>
        </section>

        <section>
          <TrendGrid
            trends={trends}
            isLoading={isLoading}
            error={null}
            hasSearched={true}
            country="TR"
            period={filters.period}
          />
        </section>
      </main>

      <EmailSignupDialog open={signupOpen} onOpenChange={setSignupOpen} country="TR" />
    </div>
  );
}