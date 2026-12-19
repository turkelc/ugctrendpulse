import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { TrendCard } from "@/components/TrendCard";
import { VideoCoverTile } from "@/components/VideoCoverTile";
import { ClickToPlayVideo } from "@/components/ClickToPlayVideo";
import { getEmbedUrl } from "@/lib/videoEmbed";

vi.mock("@/i18n/I18nContext", () => ({ useI18n: () => ({ locale: "en", t: (key: string) => key }) }));

afterEach(cleanup);

describe("card video tiles", () => {
  it.each([
    ["tiktok", "TikTok", "https://www.tiktok.com/@a/video/123"],
    ["instagram", "Instagram", "https://www.instagram.com/reel/Dg39iknAlAj/"],
    ["youtube", "YouTube", "https://www.youtube.com/watch?v=-AxlUttpqaY"],
  ])("keep the %s fallback below the player after clicking, including without a cover", (platform, label, url) => {
    const { container } = render(<MemoryRouter><TrendCard trend={{
      rank: 1, platform, topic: "Example", category: "Entertainment", videoCount: 1,
      viewCount: 10, engagementCount: 1, isNew: false, sourceUrl: url,
      trendingHistogram: [], rankHistory: [], relatedCreators: [], topVideos: [],
      relatedVideos: [{ video_id: "", title: "Clip", url, thumbnail_url: "" }],
    }} /></MemoryRouter>);
    expect(screen.getByTestId("thumb-placeholder")).toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
    const fallback = screen.getByRole("link", { name: `Open on ${label}` });
    expect(fallback).toHaveAttribute("href", url);
    expect(fallback).toHaveAttribute("target", "_blank");
    fireEvent.click(screen.getByRole("button", { name: "Play video: Clip" }));
    expect(container.querySelector("iframe")).toHaveAttribute("src", getEmbedUrl(platform, { url }));
    expect(fallback).toBeInTheDocument();
  });

  it("show the saved cover as an image that opens the video in a new tab, with no player", () => {
    const { container } = render(
      <VideoCoverTile href="https://www.tiktok.com/@a/video/123" cover="https://x.test/storage/v1/object/public/thumbnails1/a.jpg" alt="Clip" />,
    );
    const link = screen.getByRole("link", { name: "Play video: Clip" });
    expect(link).toHaveAttribute("href", "https://www.tiktok.com/@a/video/123");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByAltText("Clip")).toHaveAttribute("src", "https://x.test/storage/v1/object/public/thumbnails1/a.jpg");
    expect(container.querySelector("iframe")).toBeNull();
  });

  it.each([
    ["tiktok", "https://www.tiktok.com/@a/video/123", "https://www.tiktok.com/player/v1/123?autoplay=1&rel=0"],
    ["instagram", "https://www.instagram.com/reel/Dg39iknAlAj/", "https://www.instagram.com/reel/Dg39iknAlAj/embed"],
    ["youtube", "https://www.youtube.com/watch?v=-AxlUttpqaY", "https://www.youtube.com/embed/-AxlUttpqaY?autoplay=1&rel=0"],
  ])("load only the clicked %s card tile in place", (platform, url, embedUrl) => {
    const { container } = render(<>
      <VideoCoverTile href={url} embedUrl={getEmbedUrl(platform, { url })} cover="https://x.test/a.jpg" alt="First clip" />
      <VideoCoverTile href={url} embedUrl={embedUrl} cover="" alt="Second clip" />
    </>);
    expect(container.querySelectorAll("iframe")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Play video: First clip" }));
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(container.querySelector("iframe")).toHaveAttribute("src", embedUrl);
    expect(screen.getByRole("button", { name: "Play video: Second clip" })).toBeInTheDocument();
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
