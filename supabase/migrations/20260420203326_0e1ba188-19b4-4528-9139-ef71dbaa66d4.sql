CREATE TABLE public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title_en text NOT NULL DEFAULT '',
  title_tr text NOT NULL DEFAULT '',
  description_en text NOT NULL DEFAULT '',
  description_tr text NOT NULL DEFAULT '',
  content_en text NOT NULL DEFAULT '',
  content_tr text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL DEFAULT now(),
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Published posts are publicly readable"
ON public.blog_posts
FOR SELECT
USING (published = true);

CREATE INDEX idx_blog_posts_published ON public.blog_posts (published, published_at DESC);
CREATE INDEX idx_blog_posts_slug ON public.blog_posts (slug);