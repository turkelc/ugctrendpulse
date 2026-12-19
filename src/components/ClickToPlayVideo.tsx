import { useState } from "react";
import { Play } from "lucide-react";
import { ThumbImage } from "./ThumbImage";

/**
 * A video tile for cards and topic pages: shows the saved cover until the visitor
 * clicks it, and only then loads the platform's player in its place.
 */
export function ClickToPlayVideo({ embedUrl, watchUrl, cover, title, playLabel, iconClassName = "h-8 w-8" }: {
  embedUrl: string | null;
  watchUrl: string;
  cover: string;
  title: string;
  playLabel: string;
  iconClassName?: string;
}) {
  const [playing, setPlaying] = useState(false);

  if (playing && embedUrl) {
    return (
      <iframe
        src={embedUrl}
        title={title}
        className="h-full w-full border-0"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    );
  }

  const content = (
    <>
      <ThumbImage showIcon={false} src={cover} alt={title} />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/10 transition-colors group-hover/tile:bg-black/30">
        <Play className={`${iconClassName} text-white fill-white drop-shadow-lg`} aria-hidden="true" />
      </span>
    </>
  );

  // Without a known player address the tile opens the video on its platform instead.
  if (!embedUrl) {
    return watchUrl ? (
      <a href={watchUrl} target="_blank" rel="noopener noreferrer" aria-label={playLabel} onClick={(event) => event.stopPropagation()} className="group/tile relative block h-full w-full">
        {content}
      </a>
    ) : (
      <div className="group/tile relative block h-full w-full">{content}</div>
    );
  }

  return (
    <button type="button" aria-label={playLabel} onClick={(event) => { event.stopPropagation(); setPlaying(true); }} className="group/tile relative block h-full w-full">
      {content}
    </button>
  );
}
