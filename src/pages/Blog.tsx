import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Instagram, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n/I18nContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";

interface BlogPost {
  id: string;
  slug: string;
  title_en: string;
  title_tr: string;
  description_en: string;
  description_tr: string;
  published_at: string;
}

export default function Blog() {
  const { t, locale } = useI18n();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = locale === "tr" ? "Blog — TrendZone" : "Blog — TrendZone";
    (async () => {
      const { data } = await supabase
        .from("blog_posts")
        .select("id, slug, title_en, title_tr, description_en, description_tr, published_at")
        .eq("published", true)
        .order("published_at", { ascending: false });
      setPosts((data as BlogPost[]) ?? []);
      setLoading(false);
    })();
  }, [locale]);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === "tr" ? "tr-TR" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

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
        <h1 className="font-display font-bold text-3xl sm:text-5xl text-gradient mb-8">
          {t("blog.title")}
        </h1>

        {loading ? (
          <p className="text-muted-foreground">{t("blog.loading")}</p>
        ) : posts.length === 0 ? (
          <p className="text-muted-foreground">{t("blog.empty")}</p>
        ) : (
          <ul className="space-y-6">
            {posts.map((post) => {
              const title = locale === "tr" ? post.title_tr || post.title_en : post.title_en || post.title_tr;
              const desc = locale === "tr" ? post.description_tr || post.description_en : post.description_en || post.description_tr;
              return (
                <li key={post.id}>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="block rounded-lg border border-border/50 bg-card/50 hover:bg-card hover:border-primary/40 transition-colors p-5"
                  >
                    <p className="text-xs text-muted-foreground mb-2">{formatDate(post.published_at)}</p>
                    <h2 className="font-display font-semibold text-xl sm:text-2xl text-foreground mb-2">
                      {title}
                    </h2>
                    {desc && <p className="text-sm sm:text-base text-muted-foreground">{desc}</p>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}