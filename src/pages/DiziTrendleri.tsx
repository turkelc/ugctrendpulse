import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { TrendFilters } from "@/components/TrendFilters";
import { TrendGrid } from "@/components/TrendGrid";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { EmailSignupDialog } from "@/components/EmailSignupDialog";
import { useTrends } from "@/hooks/useTrends";
import { useI18n } from "@/i18n/I18nContext";
import { useIsMobile } from "@/hooks/use-mobile";
import type { TrendFilters as TrendFiltersType } from "@/types/trends";
import { Sparkles, Instagram, Menu, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";

const DIZI_TOPICS = ["altıüstüistanbul", "muhtemelaşk", "daha17"];
const normalize = (s: string) => s.toLocaleLowerCase("tr-TR").trim();
const DIZI_SET = new Set(DIZI_TOPICS.map(normalize));

const defaultFilters: TrendFiltersType = {
  country: "Turkey",
  period: "7",
  industry: "All Categories",
  platform: "tiktok",
};

export default function DiziTrendleri() {
  const { t, locale } = useI18n();
  const [filters, setFilters] = useState<TrendFiltersType>(defaultFilters);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const isMobile = useIsMobile();
  const [hasSearched, setHasSearched] = useState(true);
  const { trends, isLoading, error, analyzeTrends, categories, fetchCategories } = useTrends();
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);

  useEffect(() => {
    fetchCategories("TR", filters.platform, filters.period);
  }, [filters.platform, filters.period]);

  useEffect(() => {
    if (!initialLoaded) {
      setInitialLoaded(true);
      analyzeTrends({ ...filters, country: "Turkey" });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAnalyze = async () => {
    setHasSearched(true);
    await analyzeTrends({ ...filters, country: "Turkey" });
  };

  const filteredTrends = useMemo(
    () => trends.filter((tr: any) => DIZI_SET.has(normalize(tr.topic ?? ""))),
    [trends]
  );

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
              categories={categories}
              isExpanded={filtersExpanded}
              onToggleExpanded={setFiltersExpanded}
            />
          </div>
          <div className="flex justify-center">
            <Button
              size="lg"
              onClick={handleAnalyze}
              disabled={isLoading}
              className="gradient-primary text-primary-foreground font-semibold px-5 sm:px-8 h-10 sm:h-11 text-sm sm:text-base shadow-glow hover:opacity-90 transition-opacity"
            >
              {isLoading ? (
                <>
                  <Sparkles className="mr-1.5 sm:mr-2 h-4 w-4 sm:h-5 sm:w-5 animate-pulse" />
                  {t("button.analyzing")}
                </>
              ) : (
                <>
                  <Sparkles className="mr-1.5 sm:mr-2 h-4 w-4 sm:h-5 sm:w-5" />
                  {t("button.analyze")}
                </>
              )}
            </Button>
          </div>
        </section>

        <section>
          <TrendGrid
            trends={filteredTrends}
            isLoading={isLoading}
            error={error}
            hasSearched={hasSearched}
            country="TR"
            period={filters.period}
          />
        </section>
      </main>

      <EmailSignupDialog open={signupOpen} onOpenChange={setSignupOpen} country="TR" />
    </div>
  );
}