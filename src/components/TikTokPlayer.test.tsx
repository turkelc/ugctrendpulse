import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TikTokPlayer } from "./TikTokPlayer";

vi.mock("@/i18n/I18nContext", () => ({ useI18n: () => ({ locale: "tr" }) }));
afterEach(cleanup);

const setup = () => {
  render(<TikTokPlayer videoId="1234567890" title="Example video" />);
  return screen.getByTitle("Example video") as HTMLIFrameElement;
};

describe("Restored TikTok playback controls", () => {
  it("starts with the previous autoplay URL behavior", () => {
    const iframe = setup();
    fireEvent.click(screen.getByRole("button", { name: "Videoyu oynat" }));
    expect(iframe.src).toContain("&autoplay=1");
    expect(screen.getByRole("button", { name: "Videoyu durdur" })).toBeEnabled();
  });
  it("removes autoplay when stopped and can be started again", () => {
    const iframe = setup();
    const original = iframe.src;
    fireEvent.click(screen.getByRole("button", { name: "Videoyu oynat" }));
    fireEvent.click(screen.getByRole("button", { name: "Videoyu durdur" }));
    expect(iframe.src).toBe(original);
    fireEvent.click(screen.getByRole("button", { name: "Videoyu oynat" }));
    expect(iframe.src).toBe(original + "&autoplay=1");
  });
  it("does not replace the preview with an error box", () => {
    const iframe = setup();
    act(() => window.dispatchEvent(new MessageEvent("message", {
      origin: "https://www.tiktok.com", source: iframe.contentWindow,
      data: { type: "onPlayerError", value: { errorCode: 2001 }, "x-tiktok-player": true },
    })));
    fireEvent.error(iframe);
    expect(screen.getByTitle("Example video")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Videoyu oynat" })).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
