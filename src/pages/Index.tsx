import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { TrendFilters } from "@/components/TrendFilters";
import { TrendGrid } from "@/components/TrendGrid";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { FAQ } from "@/components/FAQ";
import { EmailSignupDialog } from "@/components/EmailSignupDialog";
import { useTrends } from "@/hooks/useTrends";
import { useI18n } from "@/i18n/I18nContext";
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
import { trackEvent } from "@/lib/analytics";

const COUNTRY_MAP: Record<string, string> = {
  "United States": "US",
  "Turkey": "TR",
  "Israel": "IL",
  "United Kingdom": "GB",
  "Germany": "DE",
};

const defaultFilters: TrendFiltersType = {
  country: "United States",
  period: "7",
  industry: "All Categories",
  platform: "tiktok",
};

export default function Index() {
  const { t, locale } = useI18n();
  const [filters, setFilters] = useState<TrendFiltersType>(() => ({
    ...defaultFilters,
    country: locale === "tr" ? "Turkey" : "United States",
  }));
  const [hasSearched, setHasSearched] = useState(true);
  const { trends, isLoading, error, analyzeTrends, categories, fetchCategories } = useTrends();
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupShown, setSignupShown] = useState(false);

  // Auto-open email signup popup after 10 seconds (once per session)
  useEffect(() => {
    if (signupShown) return;
    if (sessionStorage.getItem("email_signup_shown") === "1") {
      setSignupShown(true);
      return;
    }
    const timer = setTimeout(() => {
      setSignupOpen(true);
      setSignupShown(true);
      sessionStorage.setItem("email_signup_shown", "1");
    }, 10000);
    return () => clearTimeout(timer);
  }, [signupShown]);

  // When locale changes, update country accordingly
  useEffect(() => {
    if (locale === "en") {
      setFilters((f) => ({ ...f, country: "United States" }));
    } else if (locale === "tr" && filters.country !== "Turkey" && filters.country !== "United States") {
      setFilters((f) => ({ ...f, country: "Turkey" }));
    }
  }, [locale]);

  // Fetch categories when platform or country changes
  useEffect(() => {
    const countryCode = COUNTRY_MAP[filters.country] || "US";
    fetchCategories(countryCode, filters.platform, filters.period);
  }, [filters.country, filters.platform, filters.period]);

  // Auto-load trends on first mount
  useEffect(() => {
    if (!initialLoaded) {
      setInitialLoaded(true);
      analyzeTrends(filters);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAnalyze = async () => {
    trackEvent('analyze_button_click');
    setHasSearched(true);
    await analyzeTrends(filters);
  };

  // IntersectionObserver for card visibility tracking
  useEffect(() => {
    if (!hasSearched || trends.length === 0) return;
    const indices = [6, 12];
    const container = document.querySelector('[data-trend-grid]');
    if (!container) return;

    const trackedSet = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.trendIndex);
            if (!trackedSet.has(idx)) {
              trackedSet.add(idx);
              trackEvent('card_viewed', { rank: idx + 1 });
            }
          }
        });
      },
      { threshold: 0.5 }
    );

    indices.forEach((i) => {
      const el = container.querySelector(`[data-trend-index="${i}"]`);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [hasSearched, trends]);

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex h-16 items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src={trendzoneLogo} alt="TrendZone" className="h-7 shrink-0" style={{ width: 'auto' }} />
            <span className="font-display text-xl font-bold text-gradient truncate">{t("header.title")}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/how-to-use"
              className="hidden sm:inline text-sm text-foreground hover:text-primary transition-colors whitespace-nowrap"
            >
              {t("nav.howToUse")}
            </Link>
            <Link
              to="/blog"
              className="hidden sm:inline text-sm text-foreground hover:text-primary transition-colors whitespace-nowrap"
            >
              {t("nav.blog")}
            </Link>
            <a
              href="https://www.instagram.com/trendzone_me/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Instagram className="h-4 w-4" />
              <span className="hidden sm:inline">{locale === "tr" ? "Bizi takip et" : "Follow us"}</span>
            </a>
            <Button
              size="sm"
              onClick={() => setSignupOpen(true)}
              className="bg-black text-primary font-semibold border border-primary/40 hover:bg-black/80 hover:text-primary h-8 px-3"
            >
              <Mail className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">{locale === "tr" ? "Abone ol" : "Subscribe"}</span>
            </Button>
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
        <section className="text-center space-y-2 sm:space-y-4 py-2 sm:py-8 px-1 sm:px-0">
          <h1 className="font-display font-bold tracking-tight text-[clamp(0.8rem,3.7vw,1.75rem)] sm:text-5xl lg:text-6xl whitespace-nowrap leading-tight">
            <span className="text-foreground">{t("hero.prefix")}</span>
            <span className="text-gradient">{t("hero.highlight")}</span>
            <span className="text-foreground">{t("hero.suffix")}</span>
          </h1>
          <p className="hidden sm:block text-lg text-muted-foreground max-w-2xl mx-auto">
            {t("hero.subtitle")}
          </p>
        </section>

        <section className="rounded-xl border border-border/50 bg-card/50 p-3 sm:p-6 space-y-4 sm:space-y-6">
          <TrendFilters filters={filters} onFiltersChange={setFilters} categories={categories} />
          <div className="flex justify-center">
            <Button
              size="lg"
              onClick={handleAnalyze}
              disabled={isLoading}
              className="gradient-primary text-primary-foreground font-semibold px-8 shadow-glow hover:opacity-90 transition-opacity"
            >
              {isLoading ? (
                <>
                  <Sparkles className="mr-2 h-5 w-5 animate-pulse" />
                  {t("button.analyzing")}
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-5 w-5" />
                  {t("button.analyze")}
                </>
              )}
            </Button>
          </div>
        </section>

        <section>
          <TrendGrid
            trends={trends}
            isLoading={isLoading}
            error={error}
            hasSearched={hasSearched}
            country={COUNTRY_MAP[filters.country] || "US"}
            period={filters.period}
          />
        </section>

        <FAQ />
      </main>

      <EmailSignupDialog
        open={signupOpen}
        onOpenChange={setSignupOpen}
        country={COUNTRY_MAP[filters.country] || "US"}
      />

      <footer className="border-t border-border/50 py-6 mt-12">
        <div className="container flex items-center justify-center gap-4 text-sm text-muted-foreground">
          <p>{t("footer.text")}</p>
          <span>•</span>
          <Link to="/about" className="hover:text-foreground transition-colors">
            {t("nav.about")}
          </Link>
          <span>•</span>
          <Link to="/contact" className="hover:text-foreground transition-colors">
            {t("nav.contact")}
          </Link>
          <span>•</span>
          <Link to="/privacy" className="hover:text-foreground transition-colors">
            {locale === "tr" ? "Gizlilik Politikası" : "Privacy Policy"}
          </Link>
          <span>•</span>
          <a href="https://www.instagram.com/trendzone_me/" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">
            <Instagram className="h-5 w-5" />
          </a>
        </div>
      </footer>
    </div>
  );
}
