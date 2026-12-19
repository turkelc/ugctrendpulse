import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { TrendFilters } from "@/components/TrendFilters";
import { TrendGrid } from "@/components/TrendGrid";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { FAQ } from "@/components/FAQ";
import { EmailSignupDialog } from "@/components/EmailSignupDialog";
import { useTrends } from "@/hooks/useTrends";
import { useI18n } from "@/i18n/I18nContext";
import { useIsMobile } from "@/hooks/use-mobile";
import type { TrendFilters as TrendFiltersType } from "@/types/trends";
import { selectedCategories, selectedStatuses } from "@/lib/trendFilters";
import { Sparkles, Instagram, Menu, Mail } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";
import { trackEvent } from "@/lib/analytics";
import { EMAIL_SIGNUP_CARD_INDEX, shouldTriggerEmailSignup } from "@/lib/emailSignupTrigger";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Periods stored in platform_trends; queried one by one because the table's
// index only serves a latest-date lookup when the period is fixed.
const STORED_PERIODS = [7, 14, 30, 90, 120];

const COUNTRY_MAP: Record<string, string> = {
  "United States": "US",
  "Turkey": "TR",
  "Israel": "IL",
  "United Kingdom": "GB",
  "Germany": "DE",
};

const CODE_TO_COUNTRY: Record<string, string> = Object.fromEntries(
  Object.entries(COUNTRY_MAP).map(([k, v]) => [v, k])
);

const defaultFilters: TrendFiltersType = {
  country: "United States",
  period: "7",
  industry: "All Categories",
  platform: "tiktok",
};

export default function Index() {
  const { t, locale } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<TrendFiltersType>(() => {
    const platform = searchParams.get("platform") as TrendFiltersType["platform"] | null;
    const countryCode = searchParams.get("country");
    const period = searchParams.get("period");
    return {
      ...defaultFilters,
      country: countryCode && CODE_TO_COUNTRY[countryCode]
        ? CODE_TO_COUNTRY[countryCode]
        : (locale === "tr" ? "Turkey" : "United States"),
      period: period || defaultFilters.period,
      platform: platform || defaultFilters.platform,
      categoryFilters: searchParams.getAll("category"),
      stateFilters: searchParams.getAll("status").filter((s): s is NonNullable<TrendFiltersType["stateFilters"]>[number] =>
        ["new", "rising", "early", "stable", "saturated"].includes(s)),
    };
  });
  const [appliedFilters, setAppliedFilters] = useState<TrendFiltersType>(filters);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const isMobile = useIsMobile();
  const [hasSearched, setHasSearched] = useState(true);
  const { trends, isLoading, error, analyzeTrends, categories, fetchCategories } = useTrends();
  const [initialLoaded, setInitialLoaded] = useState(false);
  const selectedCountryCode = COUNTRY_MAP[filters.country] || "US";
  const { data: lastUpdated } = useQuery({
    queryKey: ["last-updated", filters.platform, selectedCountryCode],
    queryFn: async () => {
      const platforms = filters.platform === "all" ? ["tiktok", "instagram", "youtube"] : [filters.platform];
      const results = await Promise.all(
        platforms.flatMap((p) =>
          STORED_PERIODS.map((period) =>
            supabase
              .from("platform_trends")
              .select("fetch_date")
              .eq("platform", p)
              .eq("country_code", selectedCountryCode)
              .eq("period", period)
              .order("fetch_date", { ascending: false })
              .limit(1),
          ),
        ),
      );
      const dates = results
        .map((r) => r.data?.[0]?.fetch_date as string | undefined)
        .filter((d): d is string => Boolean(d));
      return dates.length > 0 ? dates.sort()[dates.length - 1] : null;
    },
    staleTime: 5 * 60 * 1000,
  });
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupShown, setSignupShown] = useState(false);

  // Wait until the user scrolls beyond the entire twelfth card, on every screen size.
  useEffect(() => {
    if (signupShown) return;
    if (sessionStorage.getItem("email_signup_shown") === "1") {
      setSignupShown(true);
      return;
    }
    if (!hasSearched || trends.length === 0) return;

    let previousScrollY = window.scrollY;

    const trigger = () => {
      setSignupOpen(true);
      setSignupShown(true);
      sessionStorage.setItem("email_signup_shown", "1");
      window.removeEventListener("scroll", onScroll);
    };

    const onScroll = () => {
      const isScrollingDown = window.scrollY > previousScrollY;
      previousScrollY = window.scrollY;
      if (!isScrollingDown) return;
      const container = document.querySelector("[data-trend-grid]");
      if (!container) return;
      const target = container.querySelector(
        `[data-trend-index="${EMAIL_SIGNUP_CARD_INDEX}"]`
      );
      if (!target) return;
      if (shouldTriggerEmailSignup(target.getBoundingClientRect().bottom, isScrollingDown)) trigger();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, [signupShown, hasSearched, trends]);

  // When locale changes, update country accordingly
  useEffect(() => {
    if (searchParams.get("country")) return;
    if (locale === "en") {
      setFilters((f) => ({ ...f, country: "United States" }));
    } else if (locale === "tr" && filters.country !== "Turkey" && filters.country !== "United States") {
      setFilters((f) => ({ ...f, country: "Turkey" }));
    }
  }, [locale]);

  // Sync filters → URL query params
  useEffect(() => {
    const params = new URLSearchParams(searchParams);
    params.set("platform", filters.platform);
    params.set("country", COUNTRY_MAP[filters.country] || "US");
    params.set("period", filters.period);
    params.delete("category");
    selectedCategories(filters).forEach((category) => params.append("category", category));
    params.delete("status");
    selectedStatuses(filters).forEach((status) => params.append("status", status));
    setSearchParams(params, { replace: true });
  }, [filters]);

  // Fetch categories when platform or country changes
  useEffect(() => {
    const countryCode = COUNTRY_MAP[filters.country] || "US";
    fetchCategories(countryCode, filters.platform, filters.period);
  }, [filters.country, filters.platform, filters.period]);

  // Auto-load trends on first mount
  useEffect(() => {
    if (!initialLoaded) {
      setInitialLoaded(true);
      analyzeTrends(filters).then(() => setAppliedFilters(filters));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAnalyze = async () => {
    trackEvent('analyze_button_click');
    setHasSearched(true);
    await analyzeTrends(filters);
    setAppliedFilters(filters);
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
              (window as any).gtagSendEvent?.();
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
              rel="noopener noreferrer" referrerPolicy="no-referrer"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Instagram className="h-4 w-4" />
              <span className="hidden sm:inline">{locale === "tr" ? "Bizi takip et" : "Follow us"}</span>
            </a>
            <button
              onClick={() => setSignupOpen(true)}
              className="flex items-center gap-1.5 text-sm text-primary hover:opacity-80 transition-opacity"
            >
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
            trends={trends}
            isLoading={isLoading}
            error={error}
            hasSearched={hasSearched}
            country={COUNTRY_MAP[appliedFilters.country] || "US"}
            period={appliedFilters.period}
            lastUpdated={lastUpdated}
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
          <a href="https://www.instagram.com/trendzone_me/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="hover:text-foreground transition-colors">
            <Instagram className="h-5 w-5" />
          </a>
        </div>
      </footer>
    </div>
  );
}
