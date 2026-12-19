export type VideoPlatform = "tiktok" | "youtube" | "instagram";

export interface VideoRef {
  video_id?: string;
  url?: string;
}

/** Address of the platform's own player for a video, or null when the video cannot be identified. */
export function getEmbedUrl(platform: string, video: VideoRef): string | null {
  const url = video.url || "";
  if (platform === "tiktok") {
    const id = url.match(/\/video\/(\d+)/)?.[1] || (/^\d+$/.test(video.video_id || "") ? video.video_id : "");
    return id ? `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0` : null;
  }
  if (platform === "youtube") {
    const id =
      url.match(/[?&]v=([\w-]{6,})/)?.[1] ||
      url.match(/youtu\.be\/([\w-]{6,})/)?.[1] ||
      url.match(/\/shorts\/([\w-]{6,})/)?.[1] ||
      (/^[\w-]{6,}$/.test(video.video_id || "") ? video.video_id : "");
    return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` : null;
  }
  if (platform === "instagram") {
    const match = url.match(/instagram\.com\/(reel|reels|p|tv)\/([\w-]+)/);
    if (!match) return null;
    const kind = match[1] === "reels" ? "reel" : match[1];
    return `https://www.instagram.com/${kind}/${match[2]}/embed`;
  }
  return null;
}

/** The video's page on its platform, opened in a new tab from a tile. */
export function getWatchUrl(platform: string, video: VideoRef): string {
  if (video.url) return video.url;
  if (platform === "youtube" && video.video_id) return `https://www.youtube.com/watch?v=${video.video_id}`;
  return "";
}
