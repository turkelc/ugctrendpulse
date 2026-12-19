/** Clean destination links only; player iframe URLs keep their playback settings. */
export function cleanVideoPlatformUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim().startsWith("//") ? `https:${value.trim()}` : value.trim());
    if (!["http:", "https:"].includes(url.protocol)) return undefined;
    const host = url.hostname.toLowerCase();
    const path = url.pathname.replace(/\/+$/, "");
    if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host)) {
      return `https://www.tiktok.com${path}`;
    }
    if (["instagram.com", "www.instagram.com", "m.instagram.com"].includes(host)) {
      return `https://www.instagram.com${path.replace(/^\/reels\//, "/reel/")}/`;
    }
    if (["youtu.be", "www.youtu.be"].includes(host)) {
      const id = path.split("/")[1];
      return id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : undefined;
    }
    if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
      // These parameters identify the destination, rather than track the visitor.
      const parameter = path === "/watch" ? "v" : path === "/results" ? "search_query" : null;
      const identifier = parameter ? url.searchParams.get(parameter) : null;
      if (parameter && !identifier) return undefined;
      return `https://www.youtube.com${path}${parameter ? `?${parameter}=${encodeURIComponent(identifier!)}` : ""}`;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
