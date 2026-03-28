import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Hash, Eye, Film, ExternalLink, Sparkles, Play } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import type { TikTokTrend } from "@/types/trends";

interface TrendCardProps {
  trend: TikTokTrend;
}

function formatNumber(num: number): string {
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toString();
}

function SparkLine({ data }: { data: number[] }) {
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
      const y = height - padding - ((v - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  // Gradient area fill
  const areaPoints = `${padding},${height - padding} ${points} ${width - padding},${height - padding}`;

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id="sparkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="hsl(var(--primary))" />
          <stop offset="100%" stopColor="hsl(var(--accent))" />
        </linearGradient>
        <linearGradient id="sparkFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="hsl(var(--primary) / 0.2)" />
          <stop offset="100%" stopColor="hsl(var(--primary) / 0)" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill="url(#sparkFill)" />
      <polyline
        points={points}
        fill="none"
        stroke="url(#sparkGrad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TikTokEmbed({ videoId }: { videoId: string }) {
  return (
    <div className="flex-shrink-0 w-[100px] rounded-lg overflow-hidden bg-secondary/30">
      <iframe
        src={`https://www.tiktok.com/player/v1/${videoId}?music_info=0&description=0&rel=0&autoplay=0`}
        className="w-full rounded-lg"
        style={{ height: 178, border: "none" }}
        allowFullScreen
        allow="encrypted-media"
        loading="lazy"
      />
    </div>
  );
}

export function TrendCard({ trend }: TrendCardProps) {
  const { t } = useI18n();
  const tiktokTagUrl = `https://www.tiktok.com/tag/${encodeURIComponent(trend.hashtag)}`;

  return (
    <Card className="gradient-card shadow-card border-border/50 overflow-hidden transition-all duration-300 hover:shadow-glow gradient-border-hover group">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-lg font-black text-primary font-display">
              {trend.rank}
            </span>
            <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-gradient transition-all">
              <Hash className="inline h-4 w-4 mr-0.5 text-accent" />
              {trend.hashtag}
            </h3>
          </div>
          {trend.isNew && (
            <Badge className="bg-primary text-primary-foreground border-0 flex items-center gap-1 shadow-[0_0_12px_hsl(var(--primary)/0.4)]">
              <Sparkles className="h-3 w-3" />
              New
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Badge variant="secondary" className="text-xs">
          {trend.industryName}
        </Badge>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3">
            <Film className="h-4 w-4 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">{t("card.videos")}</p>
              <p className="text-sm font-semibold text-foreground">{formatNumber(trend.videoCount)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3">
            <Eye className="h-4 w-4 text-accent" />
            <div>
              <p className="text-xs text-muted-foreground">{t("card.views")}</p>
              <p className="text-sm font-semibold text-foreground">{formatNumber(trend.viewCount)}</p>
            </div>
          </div>
        </div>

        {trend.trendingHistogram && trend.trendingHistogram.length > 0 && (
          <div className="pt-1">
            <p className="text-xs text-muted-foreground mb-1">{t("card.trend")}</p>
            <SparkLine data={trend.trendingHistogram} />
          </div>
        )}

        {/* Top Videos */}
        {trend.topVideos.length > 0 && (
          <div className="pt-2 border-t border-border/50 space-y-3">
            <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Play className="h-3.5 w-3.5 text-primary" />
              {t("card.popularVideos")}
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {trend.topVideos.slice(0, 3).map((video) => (
                <TikTokEmbed key={video.id} videoId={video.id} />
              ))}
            </div>
          </div>
        )}

        {/* Related Creators */}
        {trend.relatedCreators.length > 0 && (
          <div className="pt-2 border-t border-border/50">
            <p className="text-xs text-muted-foreground mb-2">{t("card.topCreators")}</p>
            <div className="flex flex-wrap gap-2">
              {trend.relatedCreators.slice(0, 4).map((creator, idx) => (
                <a
                  key={idx}
                  href={creator.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-full bg-secondary/50 px-2 py-1 hover:bg-secondary transition-colors"
                >
                  <Avatar className="h-5 w-5">
                    <AvatarImage src={creator.avatar} alt={creator.nickName} />
                    <AvatarFallback className="text-[8px]">
                      {creator.nickName.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs text-foreground truncate max-w-[80px]">
                    {creator.nickName}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* View on TikTok */}
        <a
          href={tiktokTagUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 transition-colors pt-2 border-t border-border/50"
        >
          <Play className="h-3.5 w-3.5" />
          {t("card.viewOnTiktok")}
          <ExternalLink className="h-3 w-3 ms-auto" />
        </a>
      </CardContent>
    </Card>
  );
}
