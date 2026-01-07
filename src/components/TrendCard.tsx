import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flame, TrendingUp, Minus, TrendingDown, Hash, Lightbulb, Users, Sparkles, Building2 } from "lucide-react";
import type { Trend, TrendMomentum } from "@/types/trends";
import { cn } from "@/lib/utils";

interface TrendCardProps {
  trend: Trend;
  index: number;
}

const momentumConfig: Record<TrendMomentum, { icon: typeof Flame; label: string; className: string }> = {
  hot: { icon: Flame, label: "Hot", className: "trend-hot bg-trend-hot/10" },
  rising: { icon: TrendingUp, label: "Rising", className: "trend-rising bg-trend-rising/10" },
  stable: { icon: Minus, label: "Stable", className: "trend-stable bg-trend-stable/10" },
  fading: { icon: TrendingDown, label: "Fading", className: "trend-fading bg-trend-fading/10" },
};

export function TrendCard({ trend, index }: TrendCardProps) {
  const momentum = momentumConfig[trend.momentum] || momentumConfig.stable;
  const MomentumIcon = momentum.icon;

  return (
    <Card className="gradient-card shadow-card border-border/50 overflow-hidden transition-all duration-300 hover:shadow-glow hover:border-primary/30 group">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-sm font-bold text-primary font-display">
              {index + 1}
            </span>
            <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-gradient transition-all">
              {trend.title}
            </h3>
          </div>
          <Badge 
            variant="outline" 
            className={cn("flex items-center gap-1.5 px-2.5 py-1 border-0", momentum.className)}
          >
            <MomentumIcon className="h-3.5 w-3.5" />
            {momentum.label}
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground leading-relaxed">
          {trend.description}
        </p>

        {/* Platforms */}
        <div className="flex flex-wrap gap-1.5">
          {trend.platforms.map((platform) => (
            <Badge key={platform} variant="secondary" className="text-xs">
              {platform}
            </Badge>
          ))}
        </div>

        {/* Hashtags */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Hash className="h-3.5 w-3.5" />
            <span>Hashtags</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {trend.hashtags.slice(0, 5).map((hashtag) => (
              <span 
                key={hashtag} 
                className="text-xs text-primary hover:text-primary/80 cursor-pointer transition-colors"
              >
                {hashtag.startsWith("#") ? hashtag : `#${hashtag}`}
              </span>
            ))}
          </div>
        </div>

        {/* Example Trending Posts */}
        {trend.examplePosts && trend.examplePosts.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Viral Post Examples</span>
            </div>
            <div className="space-y-2">
              {trend.examplePosts.slice(0, 3).map((post, i) => (
                <div key={i} className="bg-muted/30 rounded-lg p-3 space-y-2 border border-border/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-primary">{post.creator}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5">
                        {post.platform}
                      </Badge>
                      <span className="text-[10px] text-accent font-medium">{post.engagement}</span>
                    </div>
                  </div>
                  {post.videoHook && (
                    <p className="text-xs italic text-foreground/70 border-l-2 border-primary/50 pl-2">
                      "{post.videoHook}"
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">{post.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Content Ideas */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Content Ideas</span>
          </div>
          <ul className="space-y-1.5">
            {trend.contentIdeas.slice(0, 3).map((idea, i) => (
              <li key={i} className="text-xs text-foreground/80 pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-primary">
                {idea}
              </li>
            ))}
          </ul>
        </div>

        {/* Potential Partners */}
        {trend.potentialPartners && trend.potentialPartners.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Building2 className="h-3.5 w-3.5" />
              <span>Potential Brand Partners</span>
            </div>
            <div className="space-y-2">
              {trend.potentialPartners.slice(0, 3).map((partner, i) => (
                <div key={i} className="flex items-start gap-2 p-2 rounded-lg bg-primary/5 border border-primary/10">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">{partner.name}</span>
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                        {partner.industry}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{partner.reason}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Estimated Reach */}
        <div className="flex items-center gap-2 pt-2 border-t border-border/50">
          <Users className="h-4 w-4 text-accent" />
          <span className="text-sm text-muted-foreground">Est. Reach:</span>
          <span className="text-sm font-medium text-accent">{trend.estimatedReach}</span>
        </div>
      </CardContent>
    </Card>
  );
}