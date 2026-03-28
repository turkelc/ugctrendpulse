import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import translations, { type Locale, RTL_LOCALES } from "./translations";

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextType | null>(null);

const BROWSER_LOCALE_MAP: Record<string, Locale> = {
  en: "en",
  tr: "tr",
  he: "he",
  iw: "he",
  de: "de",
  ar: "ar",
  ru: "ru",
};

function detectLocale(): Locale {
  const stored = localStorage.getItem("locale") as Locale | null;
  if (stored && translations[stored]) return stored;

  const browserLang = navigator.language?.split("-")[0]?.toLowerCase();
  if (browserLang && BROWSER_LOCALE_MAP[browserLang]) {
    return BROWSER_LOCALE_MAP[browserLang];
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectLocale);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    localStorage.setItem("locale", l);
  };

  useEffect(() => {
    const dir = RTL_LOCALES.includes(locale) ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;
  }, [locale]);

  const t = (key: string): string => {
    return translations[locale]?.[key] ?? translations.en[key] ?? key;
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
