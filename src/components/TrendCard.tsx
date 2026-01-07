import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flame, TrendingUp, Minus, TrendingDown, Hash, Lightbulb, Users } from "lucide-react";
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