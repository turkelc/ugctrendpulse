import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Hash, Eye, Film, ExternalLink, Sparkles, Play, Heart } from "lucide-react";
import type { TikTokTrend } from "@/types/trends";
import { useEffect, useRef } from "react";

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
  const width = 120;
  const height = 32;
  const padding = 2;

  const points = data
    .map((v, i) => {
      const x = padding + (i / (data.length - 1)) * (width - padding * 2);
      const y = height - padding - ((v - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        points={points}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TikTokEmbed({ videoId }: { videoId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Load TikTok embed script if not already loaded
    if (!document.getElementById("tiktok-embed-script")) {
      const script = document.createElement("script");
      script.id = "tiktok-embed-script";
      script.src = "https://www.tiktok.com/embed.js";
      script.async = true;
      document.body.appendChild(script);
    } else {
      // Re-init embeds if script already loaded
      (window as any).tiktokEmbed?.lib?.render?.();
    }
  }, [videoId]);

  return (
    <div ref={containerRef} className="rounded-lg overflow-hidden bg-secondary/30">
      <iframe
        src={`https://www.tiktok.com/player/v1/${videoId}?music_info=0&description=0&rel=0`}
        className="w-full rounded-lg"
        style={{ height: 400 }}
        allowFullScreen
        allow="encrypted-media"
        loading="lazy"
      />
    </div>
  );
}

export function TrendCard({ trend }: TrendCardProps) {
  const tiktokTagUrl = `https://www.tiktok.com/tag/${encodeURIComponent(trend.hashtag)}`;

  return (
    <Card className="gradient-card shadow-card border-border/50 overflow-hidden transition-all duration-300 hover:shadow-glow hover:border-primary/30 group">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-sm font-bold text-primary font-display">
              {trend.rank}
            </span>
            <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-gradient transition-all">
              <Hash className="inline h-4 w-4 mr-0.5" />
              {trend.hashtag}
            </h3>
          </div>
          {trend.isNew && (
            <Badge className="bg-accent text-accent-foreground border-0 flex items-center gap-1">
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
              <p className="text-xs text-muted-foreground">Videos</p>
              <p className="text-sm font-semibold text-foreground">{formatNumber(trend.videoCount)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3">
            <Eye className="h-4 w-4 text-accent" />
            <div>
              <p className="text-xs text-muted-foreground">Views</p>
              <p className="text-sm font-semibold text-foreground">{formatNumber(trend.viewCount)}</p>
            </div>
          </div>
        </div>

        {trend.trendingHistogram && trend.trendingHistogram.length > 0 && (
          <div className="pt-1">
            <p className="text-xs text-muted-foreground mb-1">Trend</p>
            <SparkLine data={trend.trendingHistogram} />
          </div>
        )}

        {/* Top Videos */}
        {trend.topVideos.length > 0 && (
          <div className="pt-2 border-t border-border/50 space-y-3">
            <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Play className="h-3.5 w-3.5" />
              Popüler Videolar
            </p>
            <div className="space-y-2">
              {trend.topVideos.slice(0, 3).map((video) => (
                <TikTokEmbed key={video.id} videoId={video.id} />
              ))}
            </div>
          </div>
        )}

        {/* Related Creators */}
        {trend.relatedCreators.length > 0 && (
          <div className="pt-2 border-t border-border/50">
            <p className="text-xs text-muted-foreground mb-2">Top Creators</p>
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
          Popüler Videoları Gör
          <ExternalLink className="h-3 w-3 ml-auto" />
        </a>
      </CardContent>
    </Card>
  );
}
