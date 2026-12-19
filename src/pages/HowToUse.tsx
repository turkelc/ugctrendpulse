import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Instagram, ArrowLeft } from "lucide-react";
import { marked } from "marked";
import { useI18n } from "@/i18n/I18nContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";
import { HOW_TO_USE_EN, HOW_TO_USE_TR } from "@/content/howToUse";

export default function HowToUse() {
  const { t, locale } = useI18n();

  const content = locale === "tr" ? HOW_TO_USE_TR : HOW_TO_USE_EN;
  const html = marked.parse(content, { async: false }) as string;

  useEffect(() => {
    const title =
      locale === "tr"
        ? "Nasıl Kullanılır — TrendZone"
        : "How to Use — TrendZone";
    document.title = title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        locale === "tr"
          ? "TrendZone'u en verimli şekilde nasıl kullanacağına dair adım adım rehber."
          : "Step-by-step guide to getting the most out of TrendZone."
      );
    }
  }, [locale]);

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={trendzoneLogo} alt="TrendZone" className="h-7" style={{ width: "auto" }} />
            <span className="font-display text-xl font-bold text-gradient">{t("header.title")}</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/how-to-use" className="text-sm text-foreground hover:text-primary transition-colors">
              {t("nav.howToUse")}
            </Link>
            <Link to="/blog" className="text-sm text-foreground hover:text-primary transition-colors">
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
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="container px-4 py-8 sm:py-12 max-w-3xl">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          {locale === "tr" ? "Geri" : "Back"}
        </Link>

        <article>
          <div className="prose-blog" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
      </main>
    </div>
  );
}