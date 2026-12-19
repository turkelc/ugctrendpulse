import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { VideoCoverTile } from "@/components/VideoCoverTile";
import { ClickToPlayVideo } from "@/components/ClickToPlayVideo";
import { getEmbedUrl } from "@/lib/videoEmbed";

afterEach(cleanup);

describe("card video tiles", () => {
  it("show the saved cover as an image that opens the video in a new tab, with no player", () => {
    const { container } = render(
      <VideoCoverTile href="https://www.tiktok.com/@a/video/123" cover="https://x.test/storage/v1/object/public/thumbnails1/a.jpg" alt="Clip" />,
    );
    const link = screen.getByTestId("video-cover-tile");
    expect(link).toHaveAttribute("href", "https://www.tiktok.com/@a/video/123");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByAltText("Clip")).toHaveAttribute("src", "https://x.test/storage/v1/object/public/thumbnails1/a.jpg");
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("show the neutral placeholder when there is no saved cover or it fails to load", () => {
    const { container, rerender } = render(<VideoCoverTile href="https://www.tiktok.com/@a/video/123" cover="" alt="Clip" />);
    expect(screen.getByTestId("thumb-placeholder")).toBeInTheDocument();
    rerender(<VideoCoverTile href="https://www.tiktok.com/@a/video/123" cover="https://x.test/gone.jpg" alt="Clip" />);
    fireEvent.error(screen.getByAltText("Clip"));
    expect(screen.getByTestId("thumb-placeholder")).toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
  });
});

describe("topic page video tiles", () => {
  it("load the real player only after the tile is clicked", () => {
    const { container } = render(
      <ClickToPlayVideo embedUrl="https://www.tiktok.com/player/v1/123?autoplay=1&rel=0" watchUrl="https://www.tiktok.com/@a/video/123" cover="https://x.test/a.jpg" title="Clip" playLabel="Play video" />,
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByAltText("Clip")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    expect(container.querySelector("iframe")).toHaveAttribute("src", "https://www.tiktok.com/player/v1/123?autoplay=1&rel=0");
  });
});

describe("player addresses", () => {
  it("are built per platform", () => {
    expect(getEmbedUrl("tiktok", { url: "https://www.tiktok.com/@a/video/7629968906127461663" })).toBe("https://www.tiktok.com/player/v1/7629968906127461663?autoplay=1&rel=0");
    expect(getEmbedUrl("youtube", { url: "https://www.youtube.com/watch?v=-AxlUttpqaY" })).toBe("https://www.youtube.com/embed/-AxlUttpqaY?autoplay=1&rel=0");
    expect(getEmbedUrl("instagram", { url: "https://www.instagram.com/reel/Dg39iknAlAj/" })).toBe("https://www.instagram.com/reel/Dg39iknAlAj/embed");
    expect(getEmbedUrl("tiktok", { url: "https://www.tiktok.com/@creator" })).toBeNull();
  });
});
