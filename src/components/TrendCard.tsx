import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Hash, ExternalLink, Sparkles, Play, Square, Users, Flame, Rocket, Sprout, TriangleAlert, ChevronDown, Heart, MessageCircle, Music2 } from "lucide-react";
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


function SparkLine({ data, inverted = false }: { data: number[]; inverted?: boolean }) {
  if (!data || data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const width = 140;
  const height = 40;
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
    <svg width={width} height={height} className="overflow-visible">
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
  const displayPlatform = ((trend as any).displayPlatform ?? trend.platform) as string;
  const viewPlatform = ((trend as any).viewPlatform ?? displayPlatform).toLowerCase();
  const viewUrlOverride = (trend as any).viewUrl as string | undefined;
  const viewLabelOverride = (trend as any).viewLabel as string | undefined;
  const compact = (trend as any).compact === true;
  const isTikTok = trend.platform === "tiktok";
  const isYouTube = trend.platform === "youtube";
  const isInstagram = trend.platform === "instagram";

  // On mobile, hide media-heavy sections unless expanded
  const showExtras = compact ? true : (!isMobile || expanded);

  const previewVideos = (() => {
    const seen = new Set<string>();
    return trend.relatedVideos
      .filter((video) => {
        if (!(isTikTok ? video.url.includes("/video/") : Boolean(video.url))) return false;
        // Deduplicate by video_id first, then by url
        const vid = video.video_id || "";
        const dedupeKey = vid && vid !== "" ? vid : video.url;
        if (seen.has(dedupeKey)) return false;
        seen.add(dedupeKey);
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
        <div className={`flex items-center gap-2 sm:gap-3 ${compact ? "" : "items-start"}`}>
          <span className={`flex flex-shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-primary/15 font-black text-primary font-display ${compact ? "h-7 w-7 text-xs" : "h-8 w-8 sm:h-10 sm:w-10 text-sm sm:text-lg"}`}>
            {trend.rank}
          </span>
          <div className={`min-w-0 flex-1 ${compact ? "flex items-center gap-1.5 flex-wrap" : ""}`}>
            <h3 className={`font-display font-semibold text-foreground group-hover:text-gradient transition-all break-words leading-tight ${compact ? "text-sm" : "text-sm sm:text-lg"}`}>
              <Hash className="inline h-3.5 w-3.5 sm:h-4 sm:w-4 mr-0.5 text-accent" />
              {trend.topic}
            </h3>
            <div className={`flex flex-wrap items-center gap-1 sm:gap-1.5 ${compact ? "" : "mt-1"}`}>
              {/* Platform badge */}
              <Badge variant="outline" className="text-[10px] capitalize">
                {displayPlatform}
              </Badge>
              {/* Compact: category badge inline next to platform */}
              {compact && (
                <Badge variant="secondary" className="text-[10px]">
                  {t("locale") === "tr" ? (CATEGORY_TR[trend.category] ?? trend.category) : trend.category}
                </Badge>
              )}
              {/* Trend state badge */}
              {!compact && trend.trendState && (() => {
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

      <CardContent className={`flex flex-col flex-1 ${compact ? "space-y-1.5 p-2 pt-0" : "space-y-2 sm:space-y-4 p-3 sm:p-6 pt-0 sm:pt-0"}`}>
        {/* Compact: mini sparkline + single-line reason */}
        {compact && (() => {
          const reason = t("locale") === "tr" ? trend.reasonTr : trend.reasonEn;
          const sparkData = isTikTok
            ? trend.trendingHistogram
            : (trend.rankHistory && trend.rankHistory.length >= 2 ? trend.rankHistory.map(p => p.rank) : null);
          const inverted = !isTikTok;
          return (
            <div className="flex items-center gap-2">
              {sparkData && sparkData.length >= 2 && (
                <div className="flex-shrink-0 -my-1">
                  <svg width={80} height={28} className="overflow-visible">
                    {(() => {
                      const data = sparkData;
                      const max = Math.max(...data);
                      const min = Math.min(...data);
                      const range = max - min || 1;
                      const w = 80, h = 28, pad = 2;
                      const pts = data.map((v, i) => {
                        const x = pad + (i / (data.length - 1)) * (w - pad * 2);
                        const n = inverted ? (max - v) / range : (v - min) / range;
                        const y = h - pad - n * (h - pad * 2);
                        return `${x},${y}`;
                      }).join(" ");
                      return (
                        <polyline points={pts} fill="none" stroke="hsl(280 100% 70%)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      );
                    })()}
                  </svg>
                </div>
              )}
              {reason && (
                <p className="text-[11px] italic text-accent/90 leading-snug truncate flex-1 min-w-0">
                  ✨ {reason}
                </p>
              )}
            </div>
          );
        })()}

        {!compact && (
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            {t("locale") === "tr" ? (CATEGORY_TR[trend.category] ?? trend.category) : trend.category}
          </Badge>
        )}


        {/* TikTok sparkline */}
        {!compact && isTikTok && trend.trendingHistogram && trend.trendingHistogram.length > 0 && (
          <div className="pt-0.5 sm:pt-1">
            <p className="text-[10px] sm:text-xs text-muted-foreground mb-0.5 sm:mb-1">{t("card.trend")}</p>
            <SparkLine data={trend.trendingHistogram} />
          </div>
        )}

        {/* YouTube & Instagram rank trendline */}
        {!compact && (isYouTube || isInstagram) && trend.rankHistory && trend.rankHistory.length >= 2 && (
          <div className="pt-0.5 sm:pt-1">
            <p className="text-[10px] sm:text-xs text-muted-foreground mb-0.5 sm:mb-1">{t("card.trend")}</p>
            <SparkLine data={trend.rankHistory.map(p => p.rank)} inverted />
          </div>
        )}

        {/* Trending reason (from topic_insights) — fixed height to keep all sections aligned across cards */}
        {!compact && (() => {
          const reason = t("locale") === "tr" ? trend.reasonTr : trend.reasonEn;
          return (
            <div className={isMobile ? "flex items-start" : "h-10 flex items-start"}>
              {reason ? (
                <p className={`text-xs sm:text-sm italic text-accent/90 leading-snug ${isMobile && expanded ? "" : "line-clamp-2"}`}>
                  ✨ {reason}
                </p>
              ) : null}
            </div>
          );
        })()}

        {/* Mobile expand toggle */}
        {!compact && isMobile && (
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
        {showExtras && previewVideos.length > 0 && (
          <div className={compact ? "space-y-1" : "pt-2 border-t border-border/50 space-y-3"}>
            {!compact && (
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Play className="h-3.5 w-3.5 text-primary" />
                {t("card.popularVideos")}
              </p>
            )}

            {/* TikTok mockup style (used on DiziTrendleri): vertical thumb + overlay icons */}
            {isInstagram && displayPlatform === "tiktok" ? (
              <div className={`grid grid-cols-3 ${compact ? "gap-1.5" : "gap-2"}`}>
                {previewVideos.map((video, idx) => {
                  const thumbUrl = video.thumbnail_url || video.avatar || "";
                  const author = video.nickName || video.channel_title || "";
                  return (
                    <a
                      key={idx}
                      href={video.url}
                      target="_blank"
                      onClick={stop}
                      rel="noopener noreferrer"
                      className="group/tt block"
                    >
                      <div className="relative rounded-lg overflow-hidden bg-secondary/30" style={compact ? { height: 130 } : undefined}>
                        {compact ? (
                          <div className="h-full w-full relative">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={video.title || author || trend.topic}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-secondary/40">
                                <span className="text-xs font-semibold text-primary">
                                  {getInitials(author || trend.topic)}
                                </span>
                              </div>
                            )}
                            <div className="absolute top-1 left-1 flex items-center gap-1">
                              <Avatar className="h-4 w-4 border border-white/70">
                                {video.avatar ? <AvatarImage src={video.avatar} alt={author} /> : null}
                                <AvatarFallback className="text-[7px]">
                                  {getInitials(author || trend.topic)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="flex items-center justify-center h-3.5 w-3.5 rounded-full bg-black/70">
                                <Music2 className="h-2 w-2 text-white" />
                              </span>
                            </div>
                            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/70 to-transparent" />
                            <div className="absolute right-1 bottom-1 flex flex-col items-center gap-1 text-white">
                              <Heart className="h-3 w-3 fill-white" />
                              <MessageCircle className="h-3 w-3" />
                            </div>
                          </div>
                        ) : (
                        <AspectRatio ratio={9 / 16}>
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={video.title || author || trend.topic}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-secondary/40">
                              <span className="text-xs font-semibold text-primary">
                                {getInitials(author || trend.topic)}
                              </span>
                            </div>
                          )}
                          {/* Top-left avatar + TikTok logo */}
                          <div className="absolute top-1 left-1 flex items-center gap-1">
                            <Avatar className="h-5 w-5 border border-white/70">
                              {video.avatar ? <AvatarImage src={video.avatar} alt={author} /> : null}
                              <AvatarFallback className="text-[8px]">
                                {getInitials(author || trend.topic)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="flex items-center justify-center h-4 w-4 rounded-full bg-black/70">
                              <Music2 className="h-2.5 w-2.5 text-white" />
                            </span>
                          </div>
                          {/* Gradient bottom */}
                          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 to-transparent" />
                          {/* Right-side action icons */}
                          <div className="absolute right-1 bottom-1 flex flex-col items-center gap-1.5 text-white">
                            <Play className="h-3.5 w-3.5 fill-white" />
                            <Heart className="h-3.5 w-3.5 fill-white" />
                            <MessageCircle className="h-3.5 w-3.5" />
                          </div>
                        </AspectRatio>
                        )}
                      </div>
                      {!compact && author && (
                        <p className="mt-1 text-[10px] text-muted-foreground truncate">
                          @{author}
                        </p>
                      )}
                    </a>
                  );
                })}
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
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = "none";
                                const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                                if (fallback) fallback.style.display = "flex";
                              }}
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
                              href={video.url}
                              target="_blank" onClick={stop}
                              rel="noopener noreferrer"
                              className="block h-full w-full"
                            >
                              <img
                                src={thumbUrl}
                                alt={video.title || authorName}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = "none";
                                  const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                                  if (fallback) fallback.style.display = "flex";
                                }}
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
                        href={video.url}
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
        {!compact && showExtras && isYouTube && topChannels.length > 0 && (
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
        {!compact && showExtras && (isTikTok || isInstagram) && trend.relatedCreators.length > 0 && (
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
        {!compact && showExtras && !isTikTok && trend.relatedTags && trend.relatedTags.length > 0 && (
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
        {showExtras && (
        <a
          href={viewUrl}
          target="_blank" onClick={stop}
          rel="noopener noreferrer"
          className={`flex items-center gap-1.5 text-xs font-medium transition-colors mt-auto ${compact ? "pt-1" : "pt-2 border-t border-border/50"}`}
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
