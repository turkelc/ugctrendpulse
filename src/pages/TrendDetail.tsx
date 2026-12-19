import { useEffect, useState, useMemo } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Hash, ExternalLink, Eye, Video, TrendingUp, Sparkles, Play } from "lucide-react";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { ClickToPlayVideo } from "@/components/ClickToPlayVideo";
import { getEmbedUrl, getWatchUrl } from "@/lib/videoEmbed";
import { useI18n } from "@/i18n/I18nContext";
import { useIsMobile } from "@/hooks/use-mobile";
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
  tiktok: "#00EFE0",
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
  related_videos?: any;
  
  source_url: string | null;
  fetch_date: string;
  topic: string;
  country_code: string;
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
  const isMobile = useIsMobile();
  const country = (searchParams.get("country") || "US").toLowerCase() === "tr" ? "TR" : "US";
  const period = parseInt(searchParams.get("period") || "7", 10);
  const topic = decodeURIComponent(topicParam || "");

  const [loading, setLoading] = useState(true);
  const [latest, setLatest] = useState<PlatformRow[]>([]);
  const [history, setHistory] = useState<RankPoint[]>([]);
  const [actualCountry, setActualCountry] = useState<string>(country);
  const [trendsError, setTrendsError] = useState(false);
  const [insight, setInsight] = useState<{ reason_en: string | null; reason_tr: string | null } | null>(null);

  useEffect(() => {
    if (!topic) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);

      // Fetch each platform separately (30 rows per platform) so one platform
      // can't fill the whole limit and starve the others from the chart.
      const PLATFORMS = ["tiktok", "instagram", "youtube"] as const;
      const fetchPlatformRows = async (countryCode: string) => {
        const results = await Promise.all(
          PLATFORMS.map((p) =>
            supabase
              .from("platform_trends")
              .select("platform, rank, category, view_count, video_count, engagement_count, source_url, fetch_date, topic, related_tags, related_videos, country_code")
              .eq("country_code", countryCode)
              .eq("period", period)
              .eq("topic", topic.toLowerCase())
              .eq("platform", p)
              .order("fetch_date", { ascending: false })
              .limit(30)
          )
        );
        const merged: PlatformRow[] = [];
        let firstError: unknown = null;
        for (const res of results) {
          if (res.error && !firstError) firstError = res.error;
          if (res.data) merged.push(...(res.data as PlatformRow[]));
        }
        return { rows: merged, error: firstError };
      };

      let { rows, error } = await fetchPlatformRows(country);

      console.log("[TrendDetail] query", { topic, country, period, rowCount: rows?.length || 0, error });

      // Fallback: try both TR and US if no data found (topic may exist only in one region)
      let usedCountry = country;
      if (!rows || rows.length === 0) {
        const fallbackCountries = ["TR", "US"].filter((c) => c !== country);
        for (const fallbackCountry of fallbackCountries) {
          const { rows: fbRows } = await fetchPlatformRows(fallbackCountry);
          console.log("[TrendDetail] fallback query", { fallbackCountry, rowCount: fbRows?.length || 0 });
          if (fbRows && fbRows.length > 0) {
            rows = fbRows;
            usedCountry = fallbackCountry;
            break;
          }
        }
      }
      setActualCountry(usedCountry);
      setTrendsError(false);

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

  // Fetch AI-generated "why is this trending" insight
  useEffect(() => {
    if (!topic) return;
    let cancelled = false;
    const loadInsight = async () => {
      const { data } = await supabase
        .from("topic_insights")
        .select("reason_en, reason_tr, platform")
        .ilike("topic", topic)
        .eq("country_code", actualCountry)
        .order("date", { ascending: false })
        .limit(1);
      if (cancelled) return;
      const row = (data || []).find((r) => r.reason_en || r.reason_tr);
      setInsight(row ? { reason_en: row.reason_en, reason_tr: row.reason_tr } : null);
    };
    loadInsight();
    return () => {
      cancelled = true;
    };
  }, [topic, actualCountry]);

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


  const popularVideos = useMemo(() => {
    const seen = new Set<string>();
    const out: { platform: string; embedUrl: string | null; watchUrl: string; cover: string; title: string; author: string }[] = [];
    for (const r of latest) {
      const entries = Array.isArray(r.related_videos) ? (r.related_videos as any[]) : [];
      let taken = 0;
      for (const v of entries) {
        if (taken >= 4) break;
        const ref = { video_id: String(v?.video_id ?? v?.id ?? ""), url: String(v?.url ?? "") };
        const embedUrl = getEmbedUrl(r.platform, ref);
        const watchUrl = getWatchUrl(r.platform, ref);
        // Only real videos are tiles; creator-only entries have nothing to play.
        if (!embedUrl || seen.has(embedUrl)) continue;
        seen.add(embedUrl);
        taken++;
        out.push({
          platform: r.platform,
          embedUrl,
          watchUrl,
          cover: String(v?.thumbnail_url || v?.cover || ""),
          title: String(v?.title || v?.desc || ""),
          author: String(v?.nickName || v?.channel_title || v?.author || ""),
        });
      }
    }
    return out;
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
        <Button variant="ghost" onClick={() => { if (window.history.length > 1) navigate(-1); else navigate("/"); }} className="mb-6">
          <ArrowLeft className="h-4 w-4" /> {isTr ? "Geri" : "Back"}
        </Button>
        <h1 className="text-2xl font-display font-semibold mb-2">{isTr ? "Trend bulunamadı" : "Trend not found"}</h1>
        <p className="text-muted-foreground">#{topic}</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-4 max-w-5xl space-y-3">
      <Button variant="ghost" size="sm" onClick={() => { if (window.history.length > 1) navigate(-1); else navigate("/"); }} className="-ml-2 h-7 text-xs">
        <ArrowLeft className="h-3.5 w-3.5" /> {isTr ? "Geri" : "Back"}
      </Button>

      {/* Header */}
      <Card className="gradient-card border-border/50">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-gradient break-words">
                <Hash className="inline h-5 w-5 text-accent mr-0.5" />
                {topic}
              </h1>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <Badge variant="secondary" className="text-[10px] py-0 px-2">{category}</Badge>
                {platforms.map((p) => (
                  <Badge
                    key={p}
                    className="border-0 text-white capitalize text-[10px] py-0 px-2"
                    style={{ backgroundColor: PLATFORM_COLORS[p] }}
                  >
                    {PLATFORM_LABEL[p] || p}
                  </Badge>
                ))}
              </div>
            </div>
            {bestRank && (
              <div className="text-right">
                <p className="text-[9px] text-muted-foreground uppercase tracking-wider">{isTr ? "En İyi Sıra" : "Best Rank"}</p>
                <p className="font-display text-2xl font-black text-primary leading-none">#{bestRank}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* AI insight: why is this trending */}
      {insight && (isTr ? insight.reason_tr : insight.reason_en) && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-3 flex gap-2.5 items-start">
            <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-0.5">
                {isTr ? "Neden trend oluyor?" : "Why is this trending?"}
              </p>
              <p className="text-xs text-foreground/90 leading-relaxed">
                {isTr ? insight.reason_tr : insight.reason_en}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stats */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { icon: Eye, label: isTr ? "İzlenme" : "Views", value: formatNumber(totalViews) },
          { icon: Video, label: isTr ? "Video" : "Videos", value: formatNumber(totalVideos) },
          { icon: TrendingUp, label: isTr ? "Platform" : "Platforms", value: platforms.length },
          { icon: Hash, label: isTr ? "Tag" : "Tags", value: allTags.length },
        ].map((s, i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="px-2 py-1.5 flex items-center gap-2">
              <s.icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-[9px] text-muted-foreground leading-none">{s.label}</p>
                <p className="font-display text-sm font-bold leading-tight">{s.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Per-platform breakdown */}
      <Card className="border-border/50">
        <CardContent className="p-3 space-y-1.5">
          {latest.map((r) => (
            <div
              key={r.platform}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border/40 px-2.5 py-1.5"
            >
              <Badge
                className="border-0 text-white capitalize text-[10px] py-0 px-2"
                style={{ backgroundColor: PLATFORM_COLORS[r.platform] }}
              >
                {PLATFORM_LABEL[r.platform] || r.platform}
              </Badge>
              <div className="text-xs">
                <span className="text-muted-foreground">{isTr ? "Sıra" : "Rank"}:</span>{" "}
                <span className="font-semibold">#{r.rank ?? "—"}</span>
              </div>
              <div className="text-xs">
                <span className="text-muted-foreground">{isTr ? "İzlenme" : "Views"}:</span>{" "}
                <span className="font-semibold">{formatNumber(Number(r.view_count || 0))}</span>
              </div>
              <div className="text-xs">
                <span className="text-muted-foreground">{isTr ? "Video" : "Videos"}:</span>{" "}
                <span className="font-semibold">{formatNumber(r.video_count || 0)}</span>
              </div>
              {r.source_url && (
                <a
                  href={r.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ms-auto inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                >
                  <ExternalLink className="h-3 w-3" /> {isTr ? "Kaynak" : "Source"}
                </a>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Two column: trendline + tags */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {history.length >= 2 && (
          <Card className="border-border/50">
            <CardHeader className="p-3 pb-1">
              <CardTitle className="text-xs font-medium">
                {isTr ? "Platform Sıralaması" : "Cross-Platform Rank"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-1">
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.3)" />
                    <XAxis
                      dataKey="date"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={9}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis reversed stroke="hsl(var(--muted-foreground))" fontSize={9} domain={[1, 'auto']} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--background))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 6,
                        fontSize: 11,
                        padding: "4px 8px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 10 }} iconSize={8} />
                    {platforms.map((p) => (
                      <Line
                        key={p}
                        type="monotone"
                        dataKey={p}
                        name={PLATFORM_LABEL[p] || p}
                        stroke={PLATFORM_COLORS[p]}
                        strokeWidth={2}
                        dot={{ r: 2 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {allTags.length > 0 && (
          <Card className="border-border/50">
            <CardHeader className="p-3 pb-1">
              <CardTitle className="text-xs font-medium flex items-center gap-1">
                <Hash className="h-3.5 w-3.5 text-accent" />
                {isTr ? "İlgili Hashtagler" : "Related Hashtags"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-1">
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {allTags.map((tag) => (
                  <Link
                    key={tag}
                    to={`/trend/${encodeURIComponent(tag)}?country=${country}&period=${period}`}
                    className="inline-flex items-center gap-0.5 rounded-full bg-accent/10 hover:bg-accent/20 px-2.5 py-1 text-[11px] font-medium text-accent transition-colors"
                  >
                    <Hash className="h-2.5 w-2.5" />
                    {tag}
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {popularVideos.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="p-3 pb-1">
            <CardTitle className="text-xs font-medium flex items-center gap-1">
              <Play className="h-3.5 w-3.5 text-primary" />
              {t("card.popularVideos")}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-1">
            <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-thin">
              {popularVideos.map((video) => {
                const label = PLATFORM_LABEL[video.platform] || video.platform;
                const name = video.title || video.author || topic;
                return (
                  <div
                    key={video.embedUrl}
                    data-testid="detail-video-tile"
                    className={`flex-shrink-0 ${video.platform === "youtube" ? "w-[260px]" : "w-[150px]"}`}
                  >
                    <div className="rounded-lg overflow-hidden bg-secondary/30">
                      <AspectRatio ratio={video.platform === "youtube" ? 16 / 9 : 9 / 16}>
                        <ClickToPlayVideo
                          embedUrl={video.embedUrl}
                          watchUrl={video.watchUrl}
                          cover={video.cover}
                          title={name}
                          playLabel={isTr ? `Videoyu oynat: ${name}` : `Play video: ${name}`}
                        />
                      </AspectRatio>
                    </div>
                    {video.author && (
                      <p className="text-[10px] text-muted-foreground mt-1 truncate">{video.author}</p>
                    )}
                    {video.watchUrl && (
                      <a
                        href={video.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline"
                      >
                        {isTr ? `${label}'da aç` : `Open on ${label}`}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Google Trends embed - full width under the two-column grid */}
      {(() => {
        const tz = actualCountry === "TR" ? -180 : 300;
        const req = JSON.stringify({
          comparisonItem: [{ keyword: topic, geo: actualCountry, time: "today 3-m" }],
          category: 0,
          property: "",
        });
        const hl = isTr ? "tr" : "en";
        const src = `https://trends.google.com/trends/embed/explore/TIMESERIES?req=${encodeURIComponent(req)}&tz=${tz}&hl=${hl}`;
        return (
          <Card className="border-border/50">
            <CardHeader className="p-3 pb-1">
              <CardTitle className="text-xs font-medium flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5 text-primary" />
                Google Trends · {actualCountry} · {isTr ? "Son 3 ay" : "Last 3 months"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-1">
              {isMobile ? (
                <a
                  href={`https://trends.google.com/trends/explore?q=${encodeURIComponent(topic)}&geo=${actualCountry}&date=today%203-m&hl=${hl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: "#4285F4" }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {isTr ? "Google Trends'de Gör" : "View on Google Trends"} →
                </a>
              ) : trendsError ? (
                <div className="h-[380px] flex items-center justify-center text-xs text-muted-foreground border border-dashed border-border/40 rounded-md">
                  {isTr ? "Google Trends verisi yüklenemedi" : "Google Trends data could not be loaded"}
                </div>
              ) : (
                <div className="rounded-md overflow-hidden bg-white">
                  <iframe
                    key={`${topic}-${actualCountry}`}
                    src={src}
                    className="w-full border-0 block"
                    style={{ height: 380, filter: "invert(0.92) hue-rotate(180deg)" }}
                    loading="lazy"
                    onError={() => setTrendsError(true)}
                    title={`Google Trends: ${topic}`}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        );
      })()}

    </div>
  );
}
