import { useEffect, useRef, useState } from "react";
import { ExternalLink, Play } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const ORIGIN = "https://www.tiktok.com";

export function TikTokPlayer({ videoId, title, sourceUrl }: { videoId: string; title: string; sourceUrl: string }) {
  const { locale } = useI18n();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const requested = useRef(false);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused" | "error">("idle");
  const sendPlay = () => iframeRef.current?.contentWindow?.postMessage({ type: "play", "x-tiktok-player": true }, ORIGIN);

  useEffect(() => {
    ready.current = false;
    requested.current = false;
    setState("idle");
    const receive = (event: MessageEvent) => {
      if (event.origin !== ORIGIN || event.source !== iframeRef.current?.contentWindow || !event.data?.["x-tiktok-player"]) return;
      const { type, value } = event.data;
      if (type === "onPlayerReady") {
        ready.current = true;
        if (requested.current) sendPlay();
      } else if (type === "onStateChange") {
        if (value === 1) setState("playing");
        else if (value === 0 || value === 2) setState("paused");
      } else if (type === "onPlayerError" || type === "onError") {
        requested.current = false;
        setState("error");
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [videoId]);

  useEffect(() => {
    if (state !== "loading") return;
    const timeout = window.setTimeout(() => {
      requested.current = false;
      setState("error");
    }, 12000);
    return () => window.clearTimeout(timeout);
  }, [state]);

  return (
    <div data-testid={`tiktok-player-${videoId}`} className="relative h-full w-full" onClick={(event) => event.stopPropagation()}>
      {state !== "error" && <iframe
        ref={iframeRef}
        src={`${ORIGIN}/player/v1/${videoId}?controls=1&description=0&music_info=0&rel=0`}
        title={title}
        className="h-full w-full border-0"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        onError={() => setState("error")}
      />}
      {(state === "idle" || state === "loading") && <button
        type="button"
        className="absolute inset-0 z-10 flex items-center justify-center"
        disabled={state === "loading"}
        aria-label={locale === "tr" ? "Videoyu oynat" : "Play video"}
        onClick={(event) => {
          event.preventDefault();
          requested.current = true;
          setState("loading");
          if (ready.current) sendPlay();
        }}
      >
        {state === "loading" ? <span className="text-[9px] text-white bg-background/80 rounded px-1" role="status">{locale === "tr" ? "Açılıyor…" : "Loading…"}</span> : <Play className="h-6 w-6 text-white fill-white drop-shadow-lg" />}
      </button>}
      {state === "error" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-secondary p-1 text-center">
        <span className="text-[9px] text-muted-foreground" role="status">{locale === "tr" ? "Video burada açılamadı" : "Video unavailable here"}</span>
        <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[9px] text-primary underline">
          {locale === "tr" ? "TikTok'ta aç" : "Open on TikTok"}<ExternalLink className="inline h-2.5 w-2.5 ms-0.5" />
        </a>
      </div>}
    </div>
  );
}