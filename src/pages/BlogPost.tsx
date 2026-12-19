import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Instagram, ArrowLeft } from "lucide-react";
import { marked } from "marked";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n/I18nContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import trendzoneLogo from "@/assets/trendzone-logo-final.png";

interface BlogPostRow {
  id: string;
  slug: string;
  title_en: string;
  title_tr: string;
  content_en: string;
  content_tr: string;
  description_en: string;
  description_tr: string;
  published_at: string;
}

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const [post, setPost] = useState<BlogPostRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("blog_posts")
        .select("*")
        .eq("slug", slug)
        .eq("published", true)
        .maybeSingle();
      if (!data) {
        setNotFound(true);
      } else {
        setPost(data as BlogPostRow);
      }
      setLoading(false);
    })();
  }, [slug]);

  useEffect(() => {
    if (post) {
      const title = locale === "tr" ? post.title_tr || post.title_en : post.title_en || post.title_tr;
      const desc = locale === "tr" ? post.description_tr || post.description_en : post.description_en || post.description_tr;
      document.title = `${title} — TrendZone`;
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc && desc) metaDesc.setAttribute("content", desc);
    }
  }, [post, locale]);

  const title = post ? (locale === "tr" ? post.title_tr || post.title_en : post.title_en || post.title_tr) : "";
  const content = post ? (locale === "tr" ? post.content_tr || post.content_en : post.content_en || post.content_tr) : "";
  const html = content ? (marked.parse(content, { async: false }) as string) : "";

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
          to="/blog"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("blog.back")}
        </Link>

        {loading ? (
          <p className="text-muted-foreground">{t("blog.loading")}</p>
        ) : notFound || !post ? (
          <p className="text-muted-foreground">{t("blog.notFound")}</p>
        ) : (
          <article>
            <p className="text-xs text-muted-foreground mb-3">{formatDate(post.published_at)}</p>
            <h1 className="font-display font-bold text-3xl sm:text-5xl text-foreground mb-8 leading-tight">
              {title}
            </h1>
            <div
              className="prose-blog"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </article>
        )}
      </main>
    </div>
  );
}