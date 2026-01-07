import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Play, Heart, MessageCircle, Share2, Eye } from "lucide-react";
import type { ExamplePost } from "@/types/trends";
import { cn } from "@/lib/utils";

interface ExamplePostCarouselProps {
  posts: ExamplePost[];
}

const platformStyles: Record<string, { bg: string; accent: string; icon: string }> = {
  TikTok: { bg: "bg-black", accent: "text-[#ff0050]", icon: "🎵" },
  Instagram: { bg: "bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400", accent: "text-white", icon: "📸" },
  YouTube: { bg: "bg-[#ff0000]", accent: "text-white", icon: "▶️" },
  Twitter: { bg: "bg-[#1da1f2]", accent: "text-white", icon: "🐦" },
};

export function ExamplePostCarousel({ posts }: ExamplePostCarouselProps) {
  const [isPlaying, setIsPlaying] = useState<number | null>(null);

  if (!posts || posts.length === 0) return null;

  return (
    <Carousel
      opts={{
        align: "start",
        loop: true,
      }}
      className="w-full"
    >
      <CarouselContent className="-ml-2">
        {posts.map((post, index) => {
          const platform = platformStyles[post.platform] || platformStyles.TikTok;
          
          return (
            <CarouselItem key={index} className="pl-2 basis-[85%] sm:basis-[75%]">
              <div className="relative aspect-[9/16] max-h-[320px] rounded-xl overflow-hidden border border-border/50 shadow-lg group">
                {/* Video Background Mockup */}
                <div className={cn(
                  "absolute inset-0",
                  platform.bg,
                  "flex items-center justify-center"
                )}>
                  {/* Animated gradient overlay for video feel */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
                  
                  {/* Play button */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "relative z-10 h-14 w-14 rounded-full bg-white/20 backdrop-blur-sm hover:bg-white/30 hover:scale-110 transition-all",
                      isPlaying === index && "animate-pulse"
                    )}
                    onClick={() => setIsPlaying(isPlaying === index ? null : index)}
                  >
                    <Play className="h-6 w-6 text-white fill-white ml-0.5" />
                  </Button>
                  
                  {/* Platform watermark */}
                  <span className="absolute top-3 left-3 text-2xl opacity-80">
                    {platform.icon}
                  </span>
                </div>

                {/* Creator Info - Top */}
                <div className="absolute top-3 right-3 z-20">
                  <Badge 
                    variant="secondary" 
                    className="bg-black/50 backdrop-blur-sm text-white border-0 text-[10px]"
                  >
                    {post.platform}
                  </Badge>
                </div>

                {/* Content Overlay - Bottom */}
                <div className="absolute bottom-0 left-0 right-0 p-3 z-20 space-y-2">
                  {/* Creator */}
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white text-xs font-bold">
                      {post.creator?.charAt(1)?.toUpperCase() || "U"}
                    </div>
                    <span className="text-white font-semibold text-sm drop-shadow-lg">
                      {post.creator || "@creator"}
                    </span>
                  </div>

                  {/* Video Hook */}
                  {post.videoHook && (
                    <p className="text-white text-sm font-medium leading-tight drop-shadow-lg line-clamp-2">
                      "{post.videoHook}"
                    </p>
                  )}

                  {/* Description */}
                  <p className="text-white/80 text-xs line-clamp-2 drop-shadow">
                    {post.description}
                  </p>
                </div>

                {/* Right Side Actions (TikTok-style) */}
                <div className="absolute right-2 bottom-24 flex flex-col items-center gap-3 z-20">
                  <div className="flex flex-col items-center">
                    <div className="h-8 w-8 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Heart className="h-4 w-4 text-white" />
                    </div>
                    <span className="text-white text-[10px] mt-0.5 drop-shadow">
                      {formatEngagement(post.engagement, "likes")}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <div className="h-8 w-8 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <MessageCircle className="h-4 w-4 text-white" />
                    </div>
                    <span className="text-white text-[10px] mt-0.5 drop-shadow">
                      {formatEngagement(post.engagement, "comments")}
                    </span>
                  </div>
                  <div className="flex flex-col items-center">
                    <div className="h-8 w-8 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Share2 className="h-4 w-4 text-white" />
                    </div>
                    <span className="text-white text-[10px] mt-0.5 drop-shadow">Share</span>
                  </div>
                </div>

                {/* Engagement Badge */}
                <div className="absolute top-12 left-3 z-20">
                  <div className="flex items-center gap-1 bg-black/50 backdrop-blur-sm rounded-full px-2 py-1">
                    <Eye className="h-3 w-3 text-white" />
                    <span className="text-white text-[10px] font-medium">{post.engagement}</span>
                  </div>
                </div>
              </div>
            </CarouselItem>
          );
        })}
      </CarouselContent>
      
      <div className="flex items-center justify-center gap-2 mt-3">
        <CarouselPrevious className="relative inset-0 translate-x-0 translate-y-0 h-7 w-7" />
        <span className="text-xs text-muted-foreground">
          {posts.length} examples
        </span>
        <CarouselNext className="relative inset-0 translate-x-0 translate-y-0 h-7 w-7" />
      </div>
    </Carousel>
  );
}

function formatEngagement(engagement: string, type: "likes" | "comments"): string {
  // Extract numbers from engagement string like "2.5M views" or "500K likes"
  const match = engagement.match(/([\d.]+)([KMB]?)/i);
  if (!match) return type === "likes" ? "100K" : "5K";
  
  const num = parseFloat(match[1]);
  const suffix = match[2].toUpperCase();
  
  if (type === "likes") {
    // Likes are usually about 10% of views
    const likesNum = num * 0.1;
    return `${likesNum.toFixed(1)}${suffix}`;
  } else {
    // Comments are usually about 1% of views
    const commentsNum = num * 0.01;
    return `${commentsNum.toFixed(1)}${suffix}`;
  }
}
