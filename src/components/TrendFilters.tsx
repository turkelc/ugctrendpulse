import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIODS, type TrendFilters as TrendFiltersType, type Platform } from "@/types/trends";
import { useI18n } from "@/i18n/I18nContext";
import { Flame } from "lucide-react";

interface TrendFiltersProps {
  filters: TrendFiltersType;
  onFiltersChange: (filters: TrendFiltersType) => void;
  categories: string[];
}

const PLATFORMS: { label: string; value: Platform }[] = [
  { label: "All", value: "all" },
  { label: "TikTok", value: "tiktok" },
  { label: "YouTube", value: "youtube" },
  { label: "Instagram", value: "instagram" },
];

export function TrendFilters({ filters, onFiltersChange, categories }: TrendFiltersProps) {
  const { t, locale } = useI18n();

  const categoryOptions = ["All Categories", ...categories];

  const turkishCountries = [
    { label: "Türkiye", value: "Turkey" },
    { label: "Global", value: "United States" },
  ];

  return (
    <div className={`grid gap-4 items-end ${locale === "tr" ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
      {/* Platform */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">{t("filters.platform")}</label>
        <Select
          value={filters.platform}
          onValueChange={(value) => onFiltersChange({ ...filters, platform: value as Platform, industry: "All Categories" })}
        >
          <SelectTrigger className="bg-secondary border-border">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLATFORMS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Country - only show for Turkish locale */}
      {locale === "tr" && (
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted-foreground">{t("filters.country")}</label>
          <Select
            value={filters.country}
            onValueChange={(value) => onFiltersChange({ ...filters, country: value })}
          >
            <SelectTrigger className="bg-secondary border-border">
              <SelectValue placeholder={t("filters.selectCountry")} />
            </SelectTrigger>
            <SelectContent>
              {turkishCountries.map((c) => (
                <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Time Period */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">{t("filters.period")}</label>
        <Select
          value={filters.period}
          onValueChange={(value) => onFiltersChange({ ...filters, period: value })}
        >
          <SelectTrigger className="bg-secondary border-border">
            <SelectValue placeholder={t("filters.selectPeriod")} />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Category */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">{t("filters.industry")}</label>
        <Select
          value={filters.industry}
          onValueChange={(value) => onFiltersChange({ ...filters, industry: value })}
        >
          <SelectTrigger className="bg-secondary border-border">
            <SelectValue placeholder={t("filters.selectIndustry")} />
          </SelectTrigger>
          <SelectContent>
            {categoryOptions.map((cat) => (
              <SelectItem key={cat} value={cat}>{cat}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* New Only Toggle */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-transparent select-none">_</label>
        <button
          type="button"
          onClick={() => onFiltersChange({ ...filters, onlyNew: !filters.onlyNew })}
          className={`flex items-center gap-1.5 h-10 px-3 rounded-md text-sm font-medium transition-all ${
            filters.onlyNew
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Flame
            className={`h-4 w-4 transition-all ${
              filters.onlyNew
                ? "fill-trend-hot text-trend-hot drop-shadow-[0_0_6px_hsl(var(--trend-hot)/0.6)]"
                : "text-muted-foreground"
            }`}
          />
          {t("filters.newOnly")}
        </button>
      </div>
    </div>
  );
}
