import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TikTokPlayer } from "./TikTokPlayer";

vi.mock("@/i18n/I18nContext", () => ({ useI18n: () => ({ locale: "tr" }) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

function setup() {
  const view = render(<TikTokPlayer videoId="1234567890" title="Example video" sourceUrl="https://www.tiktok.com/@example/video/1234567890" />);
  const iframe = view.container.querySelector("iframe")!;
  const post = vi.spyOn(iframe.contentWindow!, "postMessage");
  const message = (type: string, value?: number, origin = "https://www.tiktok.com", source = iframe.contentWindow) => act(() => {
    window.dispatchEvent(new MessageEvent("message", { origin, source, data: { type, value, "x-tiktok-player": true } }));
  });
  return { iframe, post, message };
}

describe("TikTok playback", () => {
  it("waits for readiness, then plays without reloading the iframe", () => {
    const { iframe, post, message } = setup();
    const src = iframe.src;
    fireEvent.click(screen.getByRole("button", { name: "Videoyu oynat" }));
    expect(post).not.toHaveBeenCalled();
    message("onPlayerReady");
    expect(post).toHaveBeenCalledWith({ type: "play", "x-tiktok-player": true }, "https://www.tiktok.com");
    expect(iframe.src).toBe(src);
    expect(screen.getByRole("status")).toHaveTextContent("Açılıyor");
    message("onStateChange", 1);
    expect(screen.queryByRole("button", { name: "Videoyu oynat" })).not.toBeInTheDocument();
  });
  it("ignores messages from another origin or window", () => {
    const { post, message } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Videoyu oynat" }));
    message("onPlayerReady", undefined, "https://example.com");
    message("onPlayerReady", undefined, "https://www.tiktok.com", window);
    expect(post).not.toHaveBeenCalled();
  });
  it("shows an external alternative when TikTok reports a playback error", () => {
    const { message } = setup();
    message("onPlayerError");
    expect(screen.getByRole("link", { name: "TikTok'ta aç" })).toHaveAttribute("href", "https://www.tiktok.com/@example/video/1234567890");
    expect(screen.queryByTitle("Example video")).not.toBeInTheDocument();
  });
  it("does not pretend to play when the player never responds", () => {
    vi.useFakeTimers();
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Videoyu oynat" }));
    act(() => vi.advanceTimersByTime(12000));
    expect(screen.getByRole("status")).toHaveTextContent("Video burada açılamadı");
  });
});