import { Play } from "lucide-react";
import { ThumbImage } from "./ThumbImage";

/**
 * A video tile for trend cards: the saved cover image with a play icon on top.
 * It never loads a player; clicking opens the video on its platform in a new tab.
 */
export function VideoCoverTile({ href, cover, alt, iconClassName = "h-6 w-6" }: {
  href: string;
  cover: string;
  alt: string;
  iconClassName?: string;
}) {
  const content = (
    <>
      <ThumbImage showIcon={false} src={cover} alt={alt} />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/10 transition-colors group-hover/tile:bg-black/30">
        <Play className={`${iconClassName} text-white fill-white drop-shadow-lg`} aria-hidden="true" />
      </span>
    </>
  );
  if (!href) return <div className="group/tile relative block h-full w-full">{content}</div>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="group/tile relative block h-full w-full"
      data-testid="video-cover-tile"
    >
      {content}
    </a>
  );
}
