import { ClickToPlayVideo } from "./ClickToPlayVideo";

/**
 * A video tile for trend cards: the saved cover image with a play icon on top.
 * Clicking loads the player in place, or opens the platform when no embed exists.
 */
export function VideoCoverTile({ href, cover, alt, embedUrl = null, playLabel = `Play video: ${alt}`, iconClassName = "h-6 w-6" }: {
  href: string;
  cover: string;
  alt: string;
  embedUrl?: string | null;
  playLabel?: string;
  iconClassName?: string;
}) {
  return (
    <div className="h-full w-full" data-testid="video-cover-tile">
      <ClickToPlayVideo key={embedUrl || href} embedUrl={embedUrl} watchUrl={href} cover={cover} title={alt} playLabel={playLabel} iconClassName={iconClassName} />
    </div>
  );
}
