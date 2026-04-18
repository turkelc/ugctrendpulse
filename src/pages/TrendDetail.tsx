import { useEffect, useState, useMemo } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Hash, ExternalLink, Eye, Video, TrendingUp, Play } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";

const PLATFORM_COLORS: Record<string, string> = {
  tiktok: "#FF3A5C",
  youtube: "#FF0000",
  instagram: "#E1306C",
};

const PLATFORM_LABEL: Record<string, string> = {
  tiktok: "TikTok",
  youtube: "YouTube",
  instagram: "Instagram",
};

function formatNumber(num: number): string {
  if (!num) return "0";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toString();
}

interface PlatformRow {
  platform: string;
  rank: number | null;
  category: string | null;
  view_count: number | null;
  video_count: number | null;
  engagement_count: number | null;
  related_tags: any;
  related_videos: any;
  source_url: string | null;
  fetch_date: string;
  topic: string;
}

interface RankPoint {
  date: string;
  tiktok?: number;
  youtube?: number;
  instagram?: number;
}

export default function TrendDetail() {
  const { topic: topicParam } = useParams<{ topic: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const country = searchParams.get("country") || "US";
  const period = parseInt(searchParams.get("period") || "7", 10);
  const topic = decodeURIComponent(topicParam || "");

  const [loading, setLoading] = useState(true);
  const [latest, setLatest] = useState<PlatformRow[]>([]);
  const [history, setHistory] = useState<RankPoint[]>([]);

  useEffect(() => {
    if (!topic) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);

      // Latest row per platform (highest fetch_date)
      let { data: rows, error } = await supabase
        .from("platform_trends")
        .select("*")
        .eq("country_code", country)
        .eq("period", period)
        .ilike("topic", topic)
        .order("fetch_date", { ascending: false })
        .limit(500);

      console.log("[TrendDetail] query", { topic, country, period, rowCount: rows?.length || 0, error });

      // Fallback: try the other country if no data found (topic may exist only in TR or US)
      if (!rows || rows.length === 0) {
        const fallbackCountry = country === "US" ? "TR" : "US";
        const { data: fbRows } = await supabase
          .from("platform_trends")
          .select("*")
          .eq("country_code", fallbackCountry)
          .eq("period", period)
          .ilike("topic", topic)
          .order("fetch_date", { ascending: false })
          .limit(500);
        console.log("[TrendDetail] fallback query", { fallbackCountry, rowCount: fbRows?.length || 0 });
        if (fbRows && fbRows.length > 0) rows = fbRows;
      }

      if (cancelled) return;

      const latestPerPlatform = new Map<string, PlatformRow>();
      for (const r of rows || []) {
        const existing = latestPerPlatform.get(r.platform);
        if (!existing || r.fetch_date > existing.fetch_date) {
          latestPerPlatform.set(r.platform, r as PlatformRow);
        } else if (r.fetch_date === existing.fetch_date && (r.rank ?? 999) < (existing.rank ?? 999)) {
          latestPerPlatform.set(r.platform, r as PlatformRow);
        }
      }
      setLatest(Array.from(latestPerPlatform.values()));

      // Build cross-platform rank history: for each (platform, date), pick lowest rank across categories
      const dateMap = new Map<string, RankPoint>();
      for (const r of rows || []) {
        if (!r.rank || r.rank <= 0) continue;
        const key = r.fetch_date;
        if (!dateMap.has(key)) dateMap.set(key, { date: key });
        const point: any = dateMap.get(key)!;
        const platformKey = r.platform as "tiktok" | "youtube" | "instagram";
        if (point[platformKey] === undefined || r.rank < point[platformKey]) {
          point[platformKey] = r.rank;
        }
      }
      const sorted = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
      setHistory(sorted);
      setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [topic, country, period]);

  const platforms = useMemo(() => latest.map((r) => r.platform), [latest]);
  const totalViews = useMemo(() => latest.reduce((s, r) => s + Number(r.view_count || 0), 0), [latest]);
  const totalVideos = useMemo(() => latest.reduce((s, r) => s + (r.video_count || 0), 0), [latest]);
  const bestRank = useMemo(() => {
    const ranks = latest.map((r) => r.rank).filter((r): r is number => !!r && r > 0);
    return ranks.length ? Math.min(...ranks) : null;
  }, [latest]);

  const category = latest[0]?.category || "—";

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const r of latest) {
      if (Array.isArray(r.related_tags)) {
        for (const tag of r.related_tags as string[]) {
          if (typeof tag === "string" && tag.trim() && tag.toLowerCase() !== topic.toLowerCase()) {
            set.add(tag.trim());
          }
        }
      }
    }
    return Array.from(set).slice(0, 30);
  }, [latest, topic]);

  const allVideos = useMemo(() => {
    const seen = new Set<string>();
    const list: any[] = [];
    for (const r of latest) {
      if (!Array.isArray(r.related_videos)) continue;
      for (const v of r.related_videos as any[]) {
        const key = v.video_id || v.url;
        if (!key || seen.has(key)) continue;
        seen.add(key);
        list.push({ ...v, _platform: r.platform });
      }
    }
    return list.slice(0, 9);
  }, [latest]);

  const isTr = t("locale") === "tr";

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <Skeleton className="h-10 w-32 mb-6" />
        <Skeleton className="h-32 w-full mb-6" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (latest.length === 0) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-6xl text-center">
        <Button variant="ghost" onClick={() => navigate(-1)} className="mb-6">
          <ArrowLeft className="h-4 w-4" /> {isTr ? "Geri" : "Back"}
        </Button>
        <h1 className="text-2xl font-display font-semibold mb-2">{isTr ? "Trend bulunamadı" : "Trend not found"}</h1>
        <p className="text-muted-foreground">#{topic}</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-6">
      <Button variant="ghost" onClick={() => navigate(-1)} className="-ml-3">
        <ArrowLeft className="h-4 w-4" /> {isTr ? "Geri" : "Back"}
      </Button>

      {/* Header */}
      <Card className="gradient-card border-border/50">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-start gap-4 justify-between">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-gradient break-words">
                <Hash className="inline h-7 w-7 text-accent mr-1" />
                {topic}
              </h1>
              <div className="flex flex-wrap gap-2 mt-3">
                <Badge variant="secondary">{category}</Badge>
                {platforms.map((p) => (
                  <Badge
                    key={p}
                    className="border-0 text-white capitalize"
                    style={{ backgroundColor: PLATFORM_COLORS[p] }}
                  >
                    {PLATFORM_LABEL[p] || p}
                  </Badge>
                ))}
              </div>
            </div>
            {bestRank && (
              <div className="text-right">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{isTr ? "En İyi Sıra" : "Best Rank"}</p>
                <p className="font-display text-4xl font-black text-primary">#{bestRank}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <Eye className="h-4 w-4" /> {isTr ? "Toplam İzlenme" : "Total Views"}
            </div>
            <p className="font-display text-2xl font-bold">{formatNumber(totalViews)}</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <Video className="h-4 w-4" /> {isTr ? "Toplam Video" : "Total Videos"}
            </div>
            <p className="font-display text-2xl font-bold">{formatNumber(totalVideos)}</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <TrendingUp className="h-4 w-4" /> {isTr ? "Platform Sayısı" : "Platforms"}
            </div>
            <p className="font-display text-2xl font-bold">{platforms.length}</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <Hash className="h-4 w-4" /> {isTr ? "İlgili Tag" : "Related Tags"}
            </div>
            <p className="font-display text-2xl font-bold">{allTags.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Per-platform breakdown */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg">{isTr ? "Platform Bazlı" : "Platform Breakdown"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {latest.map((r) => (
            <div
              key={r.platform}
              className="flex flex-wrap items-center gap-4 rounded-lg border border-border/50 p-3"
            >
              <Badge
                className="border-0 text-white capitalize"
                style={{ backgroundColor: PLATFORM_COLORS[r.platform] }}
              >
                {PLATFORM_LABEL[r.platform] || r.platform}
              </Badge>
              <div className="text-sm">
                <span className="text-muted-foreground">{isTr ? "Sıra" : "Rank"}:</span>{" "}
                <span className="font-semibold">#{r.rank ?? "—"}</span>
              </div>
              <div className="text-sm">
                <span className="text-muted-foreground">{isTr ? "İzlenme" : "Views"}:</span>{" "}
                <span className="font-semibold">{formatNumber(Number(r.view_count || 0))}</span>
              </div>
              <div className="text-sm">
                <span className="text-muted-foreground">{isTr ? "Video" : "Videos"}:</span>{" "}
                <span className="font-semibold">{formatNumber(r.video_count || 0)}</span>
              </div>
              {r.source_url && (
                <a
                  href={r.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ms-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <ExternalLink className="h-3 w-3" /> {isTr ? "Kaynak" : "Source"}
                </a>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Cross-platform trendline */}
      {history.length >= 2 && (
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-lg">
              {isTr ? "Platformlar Arası Sıralama" : "Cross-Platform Rank History"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.3)" />
                  <XAxis
                    dataKey="date"
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={11}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis
                    reversed
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={11}
                    label={{ value: isTr ? "Sıra" : "Rank", angle: -90, position: "insideLeft", fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--background))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {platforms.map((p) => (
                    <Line
                      key={p}
                      type="monotone"
                      dataKey={p}
                      name={PLATFORM_LABEL[p] || p}
                      stroke={PLATFORM_COLORS[p]}
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Co-occurring tags */}
      {allTags.length > 0 && (
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Hash className="h-5 w-5 text-accent" />
              {isTr ? "Birlikte Geçen Hashtagler" : "Co-occurring Hashtags"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {allTags.map((tag) => (
                <Link
                  key={tag}
                  to={`/trend/${encodeURIComponent(tag)}?country=${country}&period=${period}`}
                  className="inline-flex items-center gap-1 rounded-full bg-accent/10 hover:bg-accent/20 px-4 py-2 text-sm font-medium text-accent transition-colors"
                >
                  <Hash className="h-3.5 w-3.5" />
                  {tag}
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Popular videos */}
      {allVideos.length > 0 && (
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Play className="h-5 w-5 text-primary" />
              {isTr ? "Popüler Videolar" : "Popular Videos"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {allVideos.map((v, idx) => {
                const thumb = v.thumbnail_url || v.cover || v.avatar || v.image_url || "";
                const title = v.title || v.desc || v.nickName || v.channel_title || topic;
                const author = v.nickName || v.channel_title || v.author || v.username || "";
                const isVertical = v._platform === "tiktok" || v._platform === "instagram";
                return (
                  <a
                    key={idx}
                    href={v.url || v.post_url || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block rounded-lg overflow-hidden bg-secondary/30 hover:ring-2 hover:ring-primary/50 transition-all"
                  >
                    <div className={`w-full bg-secondary/40 ${isVertical ? "aspect-[9/16]" : "aspect-video"}`}>
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Play className="h-8 w-8 text-primary" />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-xs text-foreground line-clamp-2 group-hover:text-primary transition-colors">
                        {title}
                      </p>
                      {author && (
                        <p className="text-[10px] text-muted-foreground mt-1 truncate">{author}</p>
                      )}
                      <Badge
                        className="border-0 text-white capitalize text-[9px] mt-2"
                        style={{ backgroundColor: PLATFORM_COLORS[v._platform] }}
                      >
                        {PLATFORM_LABEL[v._platform] || v._platform}
                      </Badge>
                    </div>
                  </a>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
