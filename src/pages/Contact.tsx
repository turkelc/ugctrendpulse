import { Link } from "react-router-dom";
import { Mail, Instagram, ArrowLeft } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useI18n } from "@/i18n/I18nContext";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";

export default function Contact() {
  const { t, locale } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={trendzoneLogo} alt="TrendZone" className="h-7" style={{ width: "auto" }} />
            <span className="font-display text-xl font-bold text-gradient">{t("header.title")}</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/how-to-use" className="text-sm text-foreground hover:text-primary transition-colors">{t("nav.howToUse")}</Link>
            <Link to="/blog" className="text-sm text-foreground hover:text-primary transition-colors">{t("nav.blog")}</Link>
            <LanguageSwitcher />
          </div>
        </div>
      </header>
      <main className="container max-w-2xl px-4 py-10 space-y-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {locale === "tr" ? "Geri" : "Back"}
        </Link>
        <h1 className="font-display text-4xl font-bold text-gradient">{t("contact.title")}</h1>
        <p className="text-lg text-muted-foreground">{t("contact.intro")}</p>
        <div className="rounded-xl border border-border/50 bg-card/50 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Mail className="h-5 w-5 text-primary" />
            <div>
              <div className="text-xs uppercase text-muted-foreground tracking-wide">{t("contact.emailLabel")}</div>
              <a href="mailto:turkelcem@gmail.com" className="text-foreground hover:text-primary transition-colors font-medium">turkelcem@gmail.com</a>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Instagram className="h-5 w-5 text-primary" />
            <div>
              <div className="text-xs uppercase text-muted-foreground tracking-wide">{t("contact.followLabel")}</div>
              <a href="https://www.instagram.com/trendzone_me/" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="text-foreground hover:text-primary transition-colors font-medium">@trendzone_me</a>
            </div>
          </div>
        </div>
      </main>
      <footer className="border-t border-border/50 py-6 mt-12">
        <div className="container flex items-center justify-center gap-4 text-sm text-muted-foreground">
          <p>{t("footer.text")}</p>
          <span>•</span>
          <Link to="/" className="hover:text-foreground transition-colors">{locale === "tr" ? "Ana sayfa" : "Home"}</Link>
        </div>
      </footer>
    </div>
  );
}