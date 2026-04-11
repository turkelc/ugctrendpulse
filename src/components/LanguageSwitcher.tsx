import { useI18n } from "@/i18n/I18nContext";
import type { Locale } from "@/i18n/translations";
import { trackEvent } from "@/lib/analytics";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const FLAG_OPTIONS: { locale: Locale; flag: string; label: string }[] = [
  { locale: "en", flag: "🇺🇸", label: "English" },
  { locale: "tr", flag: "🇹🇷", label: "Türkçe" },
];

export function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();
  const current = FLAG_OPTIONS.find((o) => o.locale === locale) ?? FLAG_OPTIONS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-1.5 h-9 px-2 rounded-md hover:bg-accent transition-colors outline-none">
        <img
          src={`https://flagcdn.com/w40/${current.locale === "en" ? "us" : "tr"}.png`}
          alt={current.label}
          className="w-6 h-4 rounded-sm object-cover"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {FLAG_OPTIONS.map((o) => (
          <DropdownMenuItem
            key={o.locale}
            onClick={() => { trackEvent('language_switch', { locale: o.locale }); setLocale(o.locale); }}
            className="gap-2 text-base cursor-pointer"
          >
            <img
              src={`https://flagcdn.com/w40/${o.locale === "en" ? "us" : "tr"}.png`}
              alt={o.label}
              className="w-6 h-4 rounded-sm object-cover"
            />
            <span>{o.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
