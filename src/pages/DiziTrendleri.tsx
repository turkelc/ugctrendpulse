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

      // Also fetch tiktok rows to source thumbnails from TikTok (mockup requirement).
      const { data: tiktokRows } = await supabase
        .from("platform_trends")
        .select("topic, related_videos, fetch_date")
        .eq("country_code", "TR")
        .eq("platform", "tiktok")
        .in("topic", DIZI_TOPICS)
        .order("fetch_date", { ascending: false });

      const tiktokVideosByTopic = new Map<string, any[]>();
      for (const r of tiktokRows ?? []) {
        if (tiktokVideosByTopic.has(r.topic)) continue;
        if (Array.isArray(r.related_videos) && r.related_videos.length > 0) {
          tiktokVideosByTopic.set(r.topic, r.related_videos as any[]);
        }
      }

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
          const trend: PlatformTrend & { displayPlatform?: string } = {
            rank: idx + 1,
            platform: row.platform ?? "instagram",
            topic,
            category: row.category ?? "Entertainment",
            videoCount: row.video_count ?? 0,
            viewCount: Number(row.view_count ?? 0),
            engagementCount: Number(row.engagement_count ?? 0),
            isNew: row.is_new ?? false,
            sourceUrl: row.source_url ?? "",
            trendingHistogram: Array.isArray(row.trending_histogram) ? row.trending_histogram : [],
            rankHistory: history,
            relatedVideos: tiktokVideosByTopic.get(topic) ?? (Array.isArray(row.related_videos) ? row.related_videos : []),
            relatedCreators: [],
            topVideos: [],
            trendState: (row.trend_state as any) ?? undefined,
            relatedTags: Array.isArray(row.related_tags) ? row.related_tags : [],
            reasonEn: ins.en,
            reasonTr: ins.tr,
          };
          (trend as any).displayPlatform = "tiktok";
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