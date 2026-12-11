// Saves remote thumbnail images into the public thumbnails bucket.
// A caller stores the returned URL only when it is non-null, i.e. after the
// file is confirmed to exist in storage.

export const THUMB_BUCKET = "thumbnails1";

export function thumbPublicUrl(folder: string, id: string): string {
  return `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/${THUMB_BUCKET}/${folder}/${id}.jpg`;
}

export function isStoredThumb(url: unknown): url is string {
  return typeof url === "string" &&
    url.startsWith(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/${THUMB_BUCKET}/`);
}

export async function thumbExists(folder: string, id: string): Promise<boolean> {
  try {
    const r = await fetch(thumbPublicUrl(folder, id), { method: "HEAD", signal: AbortSignal.timeout(10_000) });
    return r.ok;
  } catch {
    return false;
  }
}

export type ThumbResult = {
  url: string | null;
  status: "exists" | "uploaded" | "failed";
  reason?: string;
};

/**
 * Stores an image as <folder>/<id>.jpg, trying each source link in order.
 * Skips files that already exist.
 */
export async function saveThumbnail(
  supabase: any,
  folder: string,
  id: string,
  source: string | null | undefined | (string | null | undefined)[],
): Promise<ThumbResult> {
  if (!/^[\w-]+$/.test(id)) return { url: null, status: "failed", reason: "bad id" };
  if (await thumbExists(folder, id)) return { url: thumbPublicUrl(folder, id), status: "exists" };
  const sources = (Array.isArray(source) ? source : [source]).filter((u): u is string => Boolean(u));
  if (sources.length === 0) return { url: null, status: "failed", reason: "no source url" };
  const reasons: string[] = [];
  for (const sourceUrl of sources) {
    try {
      const resp = await fetch(sourceUrl, {
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!resp.ok) {
        await resp.body?.cancel();
        reasons.push(`HTTP ${resp.status}`);
        continue;
      }
      const type = resp.headers.get("content-type") ?? "";
      if (!type.startsWith("image/")) {
        await resp.body?.cancel();
        reasons.push(`not an image (${type || "no content-type"})`);
        continue;
      }
      const buf = new Uint8Array(await resp.arrayBuffer());
      if (buf.byteLength === 0) { reasons.push("empty file"); continue; }
      const { error } = await supabase.storage
        .from(THUMB_BUCKET)
        .upload(`${folder}/${id}.jpg`, buf, { contentType: type.split(";")[0], upsert: true });
      if (error) return { url: null, status: "failed", reason: `storage: ${error.message}` };
      return { url: thumbPublicUrl(folder, id), status: "uploaded" };
    } catch (e) {
      reasons.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { url: null, status: "failed", reason: reasons.join(", ") };
}

/** Instagram's own image link for a post, used when Apify gives no image link. */
export function instagramMediaUrl(postUrlOrCode: string | null | undefined): string | null {
  if (!postUrlOrCode) return null;
  const code = postUrlOrCode.match(/\/(?:reel|reels|p|tv)\/([^\/\?#]+)/)?.[1] ??
    (/^[\w-]+$/.test(postUrlOrCode) ? postUrlOrCode : null);
  return code ? `https://www.instagram.com/p/${code}/media/?size=l` : null;
}

/** Returns a function that runs tasks with at most `max` in flight. */
export function createLimiter(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function limit<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((res) => waiting.push(res));
    active++;
    try {
      return await fn();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}
