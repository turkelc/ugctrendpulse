import { useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export function TikTokPlayer({ videoId, title }: { videoId: string; title: string }) {
  const { locale } = useI18n();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(false);

  const togglePlay = () => {
    const iframe = iframeRef.current;
    if (iframe) {
      const src = iframe.src.replace("&autoplay=1", "");
      iframe.src = playing ? src : src + "&autoplay=1";
    }
    setPlaying((previous) => !previous);
  };

  return (
    <div data-testid={`tiktok-player-${videoId}`} className="relative h-full w-full" onClick={(event) => event.stopPropagation()}>
      <iframe
        ref={iframeRef}
        src={`https://www.tiktok.com/player/v1/${videoId}?controls=0&description=0&music_info=0&rel=0`}
        title={title}
        className="h-full w-full border-0"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
      <button
        type="button"
        className="absolute inset-0 z-10 flex items-center justify-center"
        aria-label={locale === "tr" ? (playing ? "Videoyu durdur" : "Videoyu oynat") : (playing ? "Stop video" : "Play video")}
        onClick={(event) => {
          event.stopPropagation();
          event.preventDefault();
          togglePlay();
        }}
      >
        {!playing ? <Play className="h-6 w-6 text-white fill-white drop-shadow-lg" /> : (
          <div className="opacity-0 hover:opacity-100 transition-opacity">
            <Square className="h-5 w-5 text-white fill-white drop-shadow-lg" />
          </div>
        )}
      </button>
    </div>
  );
}
