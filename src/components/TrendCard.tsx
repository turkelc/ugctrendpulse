import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Hash, ExternalLink, Sparkles, Play, Square, Users, Flame, Rocket, Sprout, TriangleAlert, ChevronDown, Heart, MessageCircle, Share2, Music2 } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { TREND_STATE_CONFIG, type PlatformTrend } from "@/types/trends";

const stop = (e: React.MouseEvent) => e.stopPropagation();

const ICON_MAP: Record<string, React.FC<{ className?: string; style?: React.CSSProperties }>> = {
  flame: Flame,
  rocket: Rocket,
  sprout: Sprout,
  sparkles: Sparkles,
  "triangle-alert": TriangleAlert,
};

interface TrendCardProps {
  trend: PlatformTrend;
  country?: string;
  period?: string;
}

const CATEGORY_TR: Record<string, string> = {
  "Gaming": "Oyun",
  "Food & Beverage": "Yemek & İçecek",
  "Beauty & Personal Care": "Güzellik & Bakım",
  "Entertainment": "Eğlence",
  "Sports": "Spor",
  "Music": "Müzik",
  "Travel & Events": "Seyahat",
  "Education": "Eğitim",
  "Science & Technology": "Bilim & Teknoloji",
  "How-to & Style": "Nasıl Yapılır",
  "People & Blogs": "Yaşam & Blog",
  "Pets & Animals": "Evcil Hayvanlar",
  "Apparel & Accessories": "Moda & Aksesuar",
  "Autos & Vehicles": "Otomobil",
  "News & Politics": "Haber",
  "Advertisement": "Reklam",
};

function formatNumber(num: number): string {
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toString();
}

function getInitials(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

function getTikTokCreatorUrl(profileUrl: string, nickName: string): string | null {
  if (profileUrl) return profileUrl;
  if (!nickName) return null;
  const sanitized = nickName.replace(/[^a-zA-Z0-9]/g, "");
  return sanitized ? `https://www.tiktok.com/@${sanitized}` : null;
}


function SparkLine({ data, inverted = false, width = 140, height = 40, responsive = false }: { data: number[]; inverted?: boolean; width?: number; height?: number; responsive?: boolean }) {
  if (!data || data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const padding = 4;

  const points = data
    .map((v, i) => {
      const x = padding + (i / (data.length - 1)) * (width - padding * 2);
      // If inverted (rank), lower values should be at the top
      const normalized = inverted
        ? (max - v) / range
        : (v - min) / range;
      const y = height - padding - normalized * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const areaPoints = `${padding},${height - padding} ${points} ${width - padding},${height - padding}`;

  return (
    <svg
      {...(responsive
        ? { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", className: "w-full h-full overflow-visible" }
        : { width, height, className: "overflow-visible" })}
    >
      <defs>
        <linearGradient id="sparkFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="hsl(280 100% 70% / 0.2)" />
          <stop offset="100%" stopColor="hsl(280 100% 70% / 0)" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill="url(#sparkFill)" />
      <polyline
        points={points}
        fill="none"
        stroke="hsl(280 100% 70%)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TikTokTogglePlayer({
  videoId,
  title,
}: {
  videoId: string;
  title: string;
}) {
  const [playing, setPlaying] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const togglePlay = () => {
    if (playing) {
      // Remove and re-add iframe to stop playback
      const iframe = iframeRef.current;
      if (iframe) {
        const src = iframe.src.replace("&autoplay=1", "");
        iframe.src = src;
      }
    } else {
      const iframe = iframeRef.current;
      if (iframe) {
        const src = iframe.src.replace("&autoplay=1", "");
        iframe.src = src + "&autoplay=1";
      }
    }
    setPlaying((p) => !p);
  };

  return (
    <div className="relative h-full w-full">
      <iframe
        ref={iframeRef}
        src={`https://www.tiktok.com/player/v1/${videoId}?controls=0&description=0&music_info=0&rel=0`}
        title={title}
        className="h-full w-full border-0"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
      {/* Transparent click overlay for play/pause */}
      <button
        type="button"
        className="absolute inset-0 z-10 flex items-center justify-center"
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); togglePlay(); }}
        aria-label={playing ? "Stop video" : "Play video"}
      >
        {!playing && (
          <Play className="h-6 w-6 text-white fill-white drop-shadow-lg" />
        )}
        {playing && (
          <div className="opacity-0 hover:opacity-100 transition-opacity">
            <Square className="h-5 w-5 text-white fill-white drop-shadow-lg" />
          </div>
        )}
      </button>
    </div>
  );
}

export function TrendCard({ trend, country = "US", period = "7" }: TrendCardProps) {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const [expanded, setExpanded] = useState(false);
  // Thumbnails that failed to load; their tiles are removed instead of showing an empty box.
  const [failedThumbs, setFailedThumbs] = useState<Set<string>>(new Set());
  const markThumbFailed = (url: string) =>
    setFailedThumbs((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  const displayPlatform = ((trend as any).displayPlatform ?? trend.platform) as string;
  const viewPlatform = ((trend as any).viewPlatform ?? displayPlatform).toLowerCase();
  const viewUrlOverride = (trend as any).viewUrl as string | undefined;
  const viewLabelOverride = (trend as any).viewLabel as string | undefined;
  const isTikTok = trend.platform === "tiktok";
  const isYouTube = trend.platform === "youtube";
  const isInstagram = trend.platform === "instagram";
  // Mockup layout: underlying Instagram data rendered as TikTok cards
  // (used on /dizi-trendleri). Shows sparkline + 3 thumbnails on the same row
  // with mini TikTok-style overlays. Does not affect real TikTok/Instagram cards.
  const isDiziMockup = displayPlatform === "tiktok" && isInstagram;

  // On mobile, hide media-heavy sections unless expanded
  const showExtras = !isMobile || expanded;

  const previewVideos = (() => {
    const seen = new Set<string>();
    return trend.relatedVideos
      .filter((video) => {
        const thumb = video.thumbnail_url || video.avatar || "";
        if (thumb && failedThumbs.has(thumb)) return false;
        // Instagram tiles are only an image, so one without a thumbnail is dropped.
        if (isInstagram && !thumb) return false;
        // TikTok: accept real video URLs, or creator-fallback entries that at least have a thumbnail/avatar
        if (!(isTikTok
          ? video.url.includes("/video/") || Boolean(video.thumbnail_url || video.avatar)
          : Boolean(video.url))) return false;
        // Deduplicate by video_id, then url, then creator/name, then thumbnail
        const vid = video.video_id || "";
        const dedupeKey = vid || video.url || video.nickName || video.channel_title || video.thumbnail_url || "";
        if (dedupeKey && seen.has(dedupeKey)) return false;
        if (dedupeKey) seen.add(dedupeKey);
        // Also dedupe by URL
        if (vid && video.url && seen.has(video.url)) return false;
        if (video.url) seen.add(video.url);
        return true;
      })
      .slice(0, 3);
  })();
  const topChannels = [...new Map(trend.relatedVideos.map((v) => [v.channel_title, v])).values()]
    .filter((video) => video.channel_title)
    .slice(0, 4);

  const topicUrl = isTikTok
    ? `https://www.tiktok.com/tag/${encodeURIComponent(trend.topic)}`
    : isInstagram
    ? `https://www.instagram.com/explore/tags/${encodeURIComponent(trend.topic)}/`
    : trend.sourceUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(trend.topic)}`;
  const viewUrl = viewUrlOverride || topicUrl;

  const detailUrl = `/trend/${encodeURIComponent(trend.topic)}?country=${country}&period=${period}`;

  return (
    <Link to={detailUrl} className="block h-full">
    <Card className="gradient-card shadow-card border-border/50 overflow-hidden transition-all duration-300 hover:shadow-glow gradient-border-hover group min-w-0 h-full flex flex-col cursor-pointer">
      <CardHeader className="pb-2 sm:pb-3 p-3 sm:p-6">
        <div className="flex items-start gap-2 sm:gap-3">
          <span className="flex h-8 w-8 sm:h-10 sm:w-10 flex-shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-primary/15 text-sm sm:text-lg font-black text-primary font-display">
            {trend.rank}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="font-display text-sm sm:text-lg font-semibold text-foreground group-hover:text-gradient transition-all break-words leading-tight">
                <Hash className="inline h-3.5 w-3.5 sm:h-4 sm:w-4 mr-0.5 text-accent" />
                {trend.topic}
              </h3>
              {isDiziMockup && (
                <Badge variant="outline" className="text-[10px] capitalize">
                  {displayPlatform}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 mt-1">
              {/* Platform badge (hidden in dizi mockup – shown inline with hashtag above) */}
              {!isDiziMockup && (
                <Badge variant="outline" className="text-[10px] capitalize">
                  {displayPlatform}
                </Badge>
              )}
              {/* Trend state badge */}
              {trend.trendState && (() => {
                const cfg = TREND_STATE_CONFIG[trend.trendState];
                const IconComponent = ICON_MAP[cfg.icon];
                return (
                  <Badge
                    className="border-0 flex items-center gap-1 text-white text-[10px]"
                    style={{
                      backgroundColor: cfg.color,
                      boxShadow: `0 0 12px ${cfg.color}40`,
                    }}
                  >
                    {IconComponent && <IconComponent className="h-3 w-3" style={{ fill: "none" }} />}
                    {t("locale") === "tr" ? cfg.labelTr : cfg.labelEn}
                  </Badge>
                );
              })()}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-2 sm:space-y-4 flex flex-col flex-1 p-3 sm:p-6 pt-0 sm:pt-0">
        {!isDiziMockup && (
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            {t("locale") === "tr" ? (CATEGORY_TR[trend.category] ?? trend.category) : trend.category}
          </Badge>
        )}


        {/* TikTok sparkline */}
        {isTikTok && trend.trendingHistogram && trend.trendingHistogram.length > 0 && (
          <div className="pt-0.5 sm:pt-1">
            <p className="text-[10px] sm:text-xs text-muted-foreground mb-0.5 sm:mb-1">{t("card.trend")}</p>
            <SparkLine data={trend.trendingHistogram} />
          </div>
        )}

        {/* YouTube & Instagram rank trendline (skipped in dizi mockup — combined row below) */}
        {!isDiziMockup && (isYouTube || isInstagram) && trend.rankHistory && trend.rankHistory.length >= 2 && (
          <div className="pt-0.5 sm:pt-1">
            <p className="text-[10px] sm:text-xs text-muted-foreground mb-0.5 sm:mb-1">{t("card.trend")}</p>
            <SparkLine data={trend.rankHistory.map(p => p.rank)} inverted />
          </div>
        )}

        {/* Trending reason (from topic_insights) — fixed height to keep all sections aligned across cards */}
        {(() => {
          const reason = t("locale") === "tr" ? trend.reasonTr : trend.reasonEn;
          return (
            <div className={isDiziMockup ? "flex items-start min-w-0" : isMobile ? "flex items-start" : "h-10 flex items-start"}>
              {reason ? (
                isDiziMockup ? (
                  <p
                    className="text-xs sm:text-sm italic text-accent/90 leading-snug min-w-0 w-full"
                    style={
                      expanded
                        ? undefined
                        : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }
                    }
                  >
                    ✨ {reason}
                  </p>
                ) : (
                  <p className={`text-xs sm:text-sm italic text-accent/90 leading-snug ${isMobile && expanded ? "" : "line-clamp-2"}`}>
                    ✨ {reason}
                  </p>
                )
              ) : null}
            </div>
          );
        })()}

        {/* Mobile expand toggle */}
        {isMobile && !isDiziMockup && (
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpanded((v) => !v); }}
            className="flex items-center justify-center gap-1 text-[11px] font-medium text-primary pt-0.5"
            aria-expanded={expanded}
          >
            {expanded ? (t("locale") === "tr" ? "Daha az göster" : "Show less") : (t("locale") === "tr" ? "Daha fazla göster" : "Show more")}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        )}

        {/* Example Videos (from related_videos) */}
        {previewVideos.length > 0 && (
          <div className="pt-2 border-t border-border/50 space-y-3">
            {!isDiziMockup && (
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Play className="h-3.5 w-3.5 text-primary" />
                {t("card.popularVideos")}
              </p>
            )}

            {/* Dizi mockup: sparkline on left + 3 mini TikTok-style thumbnails on right, same row */}
            {isDiziMockup ? (
              <div className="flex items-stretch gap-2">
                {/* Sparkline column (~38%) */}
                <div className="w-[38%] flex-shrink-0 rounded-md bg-secondary/20 p-1.5 flex flex-col">
                  <p className="text-[9px] text-muted-foreground mb-0.5">{t("card.trend")}</p>
                  <div className="flex-1 min-h-0">
                    {trend.rankHistory && trend.rankHistory.length >= 2 ? (
                      <SparkLine
                        data={trend.rankHistory.map((p) => p.rank)}
                        inverted
                        responsive
                        width={100}
                        height={60}
                      />
                    ) : null}
                  </div>
                </div>
                {/* 3 mini TikTok-style thumbnails */}
                <div className="flex-1 grid grid-cols-3 gap-1.5 min-w-0">
                  {previewVideos.map((video, idx) => {
                    const thumbUrl = video.thumbnail_url || video.avatar || "";
                    const author = video.nickName || "";
                    const initial = (author || trend.topic).charAt(0).toUpperCase();
                    return (
                      <a
                        key={idx}
                        href={video.url}
                        target="_blank"
                        onClick={stop}
                        rel="noopener noreferrer"
                        className="group/tt block min-w-0"
                      >
                        <div className="relative rounded-md overflow-hidden bg-secondary/40">
                          <AspectRatio ratio={9 / 16}>
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={video.title || trend.topic}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                onError={() => markThumbFailed(thumbUrl)}
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-secondary/40">
                                <span className="text-xs font-semibold text-primary">{initial}</span>
                              </div>
                            )}
                            {/* Top row: mini avatar + tiktok note icon */}
                            <div className="absolute top-1 left-1 right-1 flex items-center justify-between pointer-events-none">
                              <div className="h-4 w-4 rounded-full bg-black/60 border border-white/40 flex items-center justify-center overflow-hidden">
                                <span className="text-[7px] font-bold text-white">{initial}</span>
                              </div>
                              <Music2 className="h-2.5 w-2.5 text-white drop-shadow" />
                            </div>
                            {/* Center play */}
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                              <Play className="h-4 w-4 text-white fill-white drop-shadow" />
                            </div>
                            {/* Right side action stack */}
                            <div className="absolute right-1 bottom-1 flex flex-col items-center gap-0.5 pointer-events-none">
                              <Heart className="h-2.5 w-2.5 text-white fill-white drop-shadow" />
                              <MessageCircle className="h-2.5 w-2.5 text-white fill-white drop-shadow" />
                              <Share2 className="h-2.5 w-2.5 text-white drop-shadow" />
                            </div>
                          </AspectRatio>
                        </div>
                        <p className="text-[9px] text-muted-foreground mt-0.5 truncate">
                          @{author || trend.topic}
                        </p>
                      </a>
                    );
                  })}
                </div>
              </div>
            ) : isInstagram ? (
              <div className="grid grid-cols-3 gap-1.5">
                {previewVideos.map((video, idx) => {
                  const thumbUrl = video.thumbnail_url || video.avatar || "";
                  return (
                    <a
                      key={idx}
                      href={video.url}
                      target="_blank" onClick={stop}
                      rel="noopener noreferrer"
                      className="group/ig relative rounded-md overflow-hidden bg-secondary/30"
                    >
                      <AspectRatio ratio={displayPlatform === "tiktok" ? 9 / 16 : 1}>
                        {thumbUrl ? (
                          <>
                            <img
                              src={thumbUrl}
                              alt={video.title || trend.topic}
                              className="w-full h-full object-cover"
                              loading="lazy"
                              onError={() => markThumbFailed(thumbUrl)}
                            />
                            <div
                              className="w-full h-full items-center justify-center bg-secondary/40"
                              style={{ display: "none" }}
                            >
                              <span className="text-sm font-semibold text-primary">
                                {getInitials(trend.topic)}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-secondary/40">
                            <span className="text-sm font-semibold text-primary">
                              {getInitials(trend.topic)}
                            </span>
                          </div>
                        )}
                        {/* Hover overlay with play icon */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/ig:opacity-100 transition-opacity flex items-center justify-center">
                          <Play className="h-6 w-6 text-white fill-white" />
                        </div>
                      </AspectRatio>
                    </a>
                  );
                })}
              </div>
            ) : (
              /* TikTok & YouTube: horizontal scroll */
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                {previewVideos.map((video, idx) => {
                  const thumbUrl = video.thumbnail_url || video.avatar || "";
                  const authorName = video.nickName || video.channel_title || "";
                  const tiktokVideoId = isTikTok
                    ? video.video_id || video.url.match(/\/video\/(\d+)/)?.[1] || ""
                    : "";

                  return (
                    <div
                      key={idx}
                      className={`flex-shrink-0 group/vid ${isTikTok ? "w-[72px]" : "w-[130px]"}`}
                    >
                      <div className="rounded-lg overflow-hidden bg-secondary/30 mb-1.5">
                        <AspectRatio ratio={isTikTok ? 9 / 16 : 16 / 9}>
                          {isTikTok && tiktokVideoId ? (
                            <TikTokTogglePlayer
                              videoId={tiktokVideoId}
                              title={video.title || authorName || trend.topic}
                            />
                          ) : thumbUrl ? (
                            <a
                              href={video.url || topicUrl}
                              target="_blank" onClick={stop}
                              rel="noopener noreferrer"
                              className="block h-full w-full"
                            >
                              <img
                                src={thumbUrl}
                                alt={video.title || authorName}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                onError={() => markThumbFailed(thumbUrl)}
                              />
                              <div
                                className="w-full h-full items-center justify-center bg-secondary/40"
                                style={{ display: "none" }}
                              >
                                <span className="text-xs font-semibold text-primary">
                                  {getInitials(authorName || trend.topic)}
                                </span>
                              </div>
                            </a>
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-secondary/40">
                              <span className="text-xs font-semibold text-primary">
                                {getInitials(authorName || trend.topic)}
                              </span>
                            </div>
                          )}
                        </AspectRatio>
                      </div>
                      <a
                        href={video.url || topicUrl}
                        target="_blank" onClick={stop}
                        rel="noopener noreferrer"
                        className="block"
                      >
                        <p className="text-[10px] text-foreground leading-tight line-clamp-2 group-hover/vid:text-primary transition-colors">
                          {video.title.length > 40 ? video.title.slice(0, 40) + "…" : video.title}
                        </p>
                      </a>
                      {authorName && (
                        <p className="text-[9px] text-muted-foreground mt-0.5 truncate">
                          {authorName}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* YouTube: Top Channels */}
        {showExtras && isYouTube && topChannels.length > 0 && (
          <div className="pt-2 border-t border-border/50 min-h-[120px]">
            <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" />
              {t("card.topChannels")}
            </p>
            <div className="flex flex-wrap gap-2 content-start">
              {topChannels.map((video, idx) => (
                  <a
                    key={idx}
                    href={video.channel_url || "#"}
                    target="_blank" onClick={stop}
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-full bg-secondary/50 px-2 py-1 hover:bg-secondary transition-colors"
                  >
                    <Avatar className="h-5 w-5">
                      <AvatarFallback className="text-[8px] bg-primary/20 text-primary">
                        {(video.channel_title || "?").charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs text-foreground truncate max-w-[80px]">
                      {video.channel_title}
                    </span>
                  </a>
                ))}
            </div>
          </div>
        )}

        {/* TikTok & Instagram: Related Creators */}
        {showExtras && (isTikTok || isInstagram) && trend.relatedCreators.length > 0 && (
          <div className="pt-2 border-t border-border/50 min-h-[120px]">
            <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" />
              {t("card.topCreators")}
            </p>
            <div className="flex flex-wrap gap-2 content-start">
              {trend.relatedCreators.slice(0, 4).map((creator, idx) => {
                const creatorUrl = isTikTok
                  ? getTikTokCreatorUrl(creator.profileUrl, creator.nickName)
                  : creator.profileUrl;
                const baseClasses = "flex items-center gap-1.5 rounded-full bg-secondary/50 px-2 py-1";
                const children = (
                  <>
                    <Avatar className="h-5 w-5">
                      {creator.avatar ? <AvatarImage src={creator.avatar} alt={creator.nickName} /> : null}
                      <AvatarFallback className="text-[8px] bg-primary/20 text-primary">
                        {(creator.nickName || "?").charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-xs text-foreground truncate max-w-[80px]">
                      {creator.nickName}
                    </span>
                  </>
                );
                return creatorUrl ? (
                  <a
                    key={idx}
                    href={creatorUrl}
                    target="_blank" onClick={stop}
                    rel="noopener noreferrer"
                    className={`${baseClasses} hover:bg-secondary transition-colors`}
                  >
                    {children}
                  </a>
                ) : (
                  <div key={idx} className={baseClasses}>
                    {children}
                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* Related Tags - Instagram & YouTube only */}
        {showExtras && !isTikTok && trend.relatedTags && trend.relatedTags.length > 0 && (
          <div className="pt-2 border-t border-border/50 min-h-[144px]">
            <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5 text-accent" />
              {t("card.relatedTags")}
            </p>
            <div className="flex flex-wrap gap-1.5 content-start">
              {trend.relatedTags.map((tag, idx) => (
                <a
                  key={idx}
                  href={
                    isInstagram
                      ? `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`
                      : `https://www.youtube.com/results?search_query=${encodeURIComponent(tag)}`
                  }
                  target="_blank" onClick={stop}
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 rounded-full bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent hover:bg-accent/20 transition-colors cursor-pointer"
                >
                  <Hash className="h-2.5 w-2.5" />
                  {tag}
                </a>
              ))}
            </div>
          </div>
        )}

        {/* View link */}
        {showExtras && !isDiziMockup && (
        <a
          href={viewUrl}
          target="_blank" onClick={stop}
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-xs font-medium transition-colors pt-2 border-t border-border/50 mt-auto"
          style={{ color: "hsl(280 100% 70%)" }}
        >
          <Play className="h-3.5 w-3.5" />
          {viewLabelOverride ?? (viewPlatform === "tiktok" ? t("card.viewOnTiktok") : viewPlatform === "instagram" ? t("card.viewOnInstagram") : t("card.viewOnYoutube"))}
          <ExternalLink className="h-3 w-3 ms-auto" />
        </a>
        )}
      </CardContent>
    </Card>
    </Link>
  );
}
