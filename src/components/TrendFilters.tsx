import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIODS, PERIODS_TR, TREND_STATE_CONFIG, type TrendFilters as TrendFiltersType, type Platform, type TrendState } from "@/types/trends";
import { useI18n } from "@/i18n/I18nContext";
import { Flame, Rocket, Sprout, Sparkles, TriangleAlert, SlidersHorizontal, X, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu";
import { selectedCategories, selectedStatuses } from "@/lib/trendFilters";
import { useIsMobile } from "@/hooks/use-mobile";
import { trackEvent } from "@/lib/analytics";

const ICON_MAP: Record<string, React.FC<{ className?: string; style?: React.CSSProperties }>> = {
  flame: Flame,
  rocket: Rocket,
  sprout: Sprout,
  sparkles: Sparkles,
  "triangle-alert": TriangleAlert,
};

interface TrendFiltersProps {
  filters: TrendFiltersType;
  onFiltersChange: (filters: TrendFiltersType) => void;
  categories: string[];
  isExpanded?: boolean;
  onToggleExpanded?: (expanded: boolean) => void;
  hidePlatform?: boolean;
  fixedCategoryLabel?: string;
}

const PLATFORMS: { label: string; value: Platform }[] = [
  { label: "All", value: "all" },
  { label: "TikTok", value: "tiktok" },
  { label: "YouTube", value: "youtube" },
  { label: "Instagram", value: "instagram" },
];

const ALL_STATES: TrendState[] = ["new", "rising", "early", "stable", "saturated"];

const CATEGORY_TR: Record<string, string> = {
  "Advertisement": "Reklam",
  "Apparel & Accessories": "Moda & Aksesuar",
  "Autos & Vehicles": "Otomobil",
  "Beauty & Personal Care": "Güzellik & Bakım",
  "Education": "Eğitim",
  "Entertainment": "Eğlence",
  "Financial Services": "Finans",
  "Food & Beverage": "Yemek & İçecek",
  "Gaming": "Oyun",
  "How-to & Style": "Nasıl Yapılır",
  "Music": "Müzik",
  "News & Politics": "Haber & Politika",
  "People & Blogs": "Yaşam & Blog",
  "Pets & Animals": "Evcil Hayvanlar",
  "Science & Technology": "Bilim & Teknoloji",
  "Sports": "Spor",
  "Travel & Events": "Seyahat & Etkinlik",
};

export function TrendFilters({
  filters,
  onFiltersChange,
  categories,
  isExpanded = false,
  onToggleExpanded,
  hidePlatform = false,
  fixedCategoryLabel,
}: TrendFiltersProps) {
  const { t, locale } = useI18n();
  const isMobile = useIsMobile();

  const setIsExpanded = onToggleExpanded || (() => {});

  const allLabel = locale === "tr" ? "Tüm Kategoriler" : "All Categories";
  const mapped = categories.map(c => ({
    value: c,
    label: locale === "tr" ? (CATEGORY_TR[c] || c) : c,
  }));
  mapped.sort((a, b) => a.label.localeCompare(b.label, locale === "tr" ? "tr" : "en"));
  const categoryOptions = [{ value: "All Categories", label: allLabel }, ...mapped];
  const periods = locale === "tr" ? PERIODS_TR : PERIODS;

  const turkishCountries = [
    { label: "Türkiye", value: "Turkey" },
    { label: "Global", value: "United States" },
  ];

  const toggleState = (state: TrendState) => {
    const current = selectedStatuses(filters);
    const next = current.includes(state)
      ? current.filter((s) => s !== state)
      : [...current, state];
    onFiltersChange({ ...filters, stateFilters: next, onlyNew: false });
  };

  const activeStates = selectedStatuses(filters);
  const activeCategories = selectedCategories(filters);
  const toggleCategory = (category: string) => {
    const next = category === "All Categories" ? [] : activeCategories.includes(category)
      ? activeCategories.filter((c) => c !== category) : [...activeCategories, category];
    trackEvent("category_filter_change", { category: next.join(",") });
    onFiltersChange({ ...filters, industry: next[0] || "All Categories", categoryFilters: next });
  };

  const platformLabel = PLATFORMS.find(p => p.value === filters.platform)?.label || filters.platform;
  const periodLabel = periods.find(p => p.value === filters.period)?.label || filters.period;
  const countryLabel = locale === "tr" ? turkishCountries.find(c => c.value === filters.country)?.label : undefined;
  const categoryLabel = fixedCategoryLabel ?? (activeCategories.length === 0 ? allLabel
    : activeCategories.map(c => categoryOptions.find(option => option.value === c)?.label || c).join(", "));

  // Mobile compact view: show active filter chips + toggle button
  if (isMobile && !isExpanded) {
    const chips: string[] = hidePlatform ? [periodLabel, categoryLabel] : [platformLabel, periodLabel, categoryLabel];
    if (countryLabel) chips.splice(1, 0, countryLabel);

    return (
      <div className="flex items-center gap-2 overflow-hidden">
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {chips.map((chip, i) => (
            <span
              key={i}
              className="inline-flex items-center px-2 py-1 rounded-md bg-secondary text-[11px] font-medium text-foreground whitespace-nowrap border border-border/50"
            >
              {chip}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setIsExpanded(true); }}
          className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary/10 text-primary text-xs font-semibold border border-primary/20"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {locale === "tr" ? "Filtrele" : "Filter"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className={`grid gap-3 items-end grid-cols-1 ${locale === "tr" ? (hidePlatform ? "sm:grid-cols-3" : "sm:grid-cols-4") : (hidePlatform ? "sm:grid-cols-2" : "sm:grid-cols-3")}`}>
        {/* Platform */}
        {!hidePlatform && (
        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-medium text-muted-foreground">{t("filters.platform")}</label>
          <Select
            value={filters.platform}
            onValueChange={(value) => { trackEvent('platform_filter_change', { platform: value }); onFiltersChange({ ...filters, platform: value as Platform, industry: "All Categories", categoryFilters: [] }); }}
          >
            <SelectTrigger className="h-9 sm:h-10 text-xs sm:text-sm bg-secondary border-border" onClick={(e) => e.stopPropagation()}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PLATFORMS.map((p) => (
                <SelectItem key={p.value} value={p.value} className="text-xs sm:text-sm">{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        )}

        {locale === "tr" && (
          <div className="space-y-1">
            <label className="text-xs sm:text-sm font-medium text-muted-foreground">{t("filters.country")}</label>
            <Select
              value={filters.country}
              onValueChange={(value) => { trackEvent('country_filter_change', { country: value }); onFiltersChange({ ...filters, country: value }); }}
            >
              <SelectTrigger className="h-9 sm:h-10 text-xs sm:text-sm bg-secondary border-border" onClick={(e) => e.stopPropagation()}>
                <SelectValue placeholder={t("filters.selectCountry")} />
              </SelectTrigger>
              <SelectContent>
                {turkishCountries.map((c) => (
                  <SelectItem key={c.value} value={c.value} className="text-xs sm:text-sm">{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-medium text-muted-foreground">{t("filters.period")}</label>
          <Select
            value={filters.period}
            onValueChange={(value) => { trackEvent('period_filter_change', { period: value }); onFiltersChange({ ...filters, period: value, industry: "All Categories", categoryFilters: [] }); }}
          >
            <SelectTrigger className="h-9 sm:h-10 text-xs sm:text-sm bg-secondary border-border" onClick={(e) => e.stopPropagation()}>
              <SelectValue placeholder={t("filters.selectPeriod")} />
            </SelectTrigger>
            <SelectContent>
              {periods.map((p) => (
                <SelectItem key={p.value} value={p.value} className="text-xs sm:text-sm">{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-xs sm:text-sm font-medium text-muted-foreground">{t("filters.category")}</label>
          {fixedCategoryLabel ? (
            <div className="h-9 sm:h-10 flex items-center px-3 rounded-md bg-secondary border border-border text-xs sm:text-sm text-foreground">
              {fixedCategoryLabel}
            </div>
          ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label={t("filters.category")} onClick={(e) => e.stopPropagation()}
                className="flex h-9 sm:h-10 w-full items-center justify-between gap-2 rounded-md border border-border px-3 text-xs sm:text-sm bg-secondary">
                <span className="truncate">{categoryLabel}</span><ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-80 overflow-y-auto" align="start">
              {categoryOptions.map((cat) => (
                <DropdownMenuCheckboxItem key={cat.value}
                  checked={cat.value === "All Categories" ? activeCategories.length === 0 : activeCategories.includes(cat.value)}
                  onSelect={(event) => event.preventDefault()} onCheckedChange={() => toggleCategory(cat.value)}
                  className="text-xs sm:text-sm">{cat.label}</DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          )}
        </div>
      </div>

      {/* Trend State Toggles */}
      <div role="group" aria-label={locale === "tr" ? "Trend durumu" : "Trend status"} className="flex flex-wrap gap-2 pt-2 border-t border-border/30 justify-center">
        {ALL_STATES.map((state) => {
          const cfg = TREND_STATE_CONFIG[state];
          const isActive = activeStates.includes(state);
          const label = locale === "tr" ? cfg.labelTr : cfg.labelEn;
          const IconComponent = ICON_MAP[cfg.icon];

          return (
            <button
              key={state}
              type="button"
              aria-pressed={isActive}
              onClick={(e) => { e.stopPropagation(); trackEvent('badge_filter_toggle', { state }); toggleState(state); }}
              className="flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold transition-all border"
              style={{
                borderColor: isActive ? cfg.color : `${cfg.color}60`,
                backgroundColor: isActive ? cfg.color : "transparent",
                color: isActive ? "#fff" : `${cfg.color}90`,
                boxShadow: isActive ? `0 0 12px ${cfg.color}40` : "none",
              }}
            >
              {IconComponent && (
                <IconComponent
                  className="h-3.5 w-3.5"
                  style={{
                    fill: isActive ? "currentColor" : "none",
                    opacity: isActive ? 1 : 0.5,
                  }}
                />
              )}
              {label}
            </button>
          );
        })}
      </div>

      {isMobile && isExpanded && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setIsExpanded(false); }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-muted text-muted-foreground text-xs font-semibold border border-border/50"
          >
            <X className="h-3.5 w-3.5" />
            {locale === "tr" ? "Kapat" : "Close"}
          </button>
        </div>
      )}
    </div>
  );
}
