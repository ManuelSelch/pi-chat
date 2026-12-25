/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutoScroll } from "../hooks/use-auto-scroll.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** jsdom has no layout; these values model the document's scroll geometry. */
const viewport = { scrollY: 0, scrollHeight: 2000, innerHeight: 1000 };

function installViewport(): void {
  Object.defineProperty(window, "innerHeight", { configurable: true, get: () => viewport.innerHeight });
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => viewport.scrollY });
  Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, get: () => viewport.scrollHeight });
}

function atBottom(): void {
  viewport.scrollY = viewport.scrollHeight - viewport.innerHeight;
}

function distanceFromBottom(): number {
  return viewport.scrollHeight - viewport.scrollY - viewport.innerHeight;
}

function Harness({ followKey, sessionId = "session", footerHeight = 100, paused }: { followKey: string; sessionId?: string; footerHeight?: number; paused?: boolean }) {
  const bottomRef = useAutoScroll({ sessionId, followKey, footerHeight, paused });
  return <div ref={bottomRef} data-testid="bottom" />;
}

async function flushFrame(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

describe("useAutoScroll", () => {
  let scrollTo: ReturnType<typeof vi.spyOn>;
  let scrollIntoView: ReturnType<typeof vi.spyOn>;
  let resizeTranscript: () => void;
  let observe: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    observe = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: ResizeObserverCallback) {
        resizeTranscript = () => callback([], this as unknown as ResizeObserver);
      }
      observe = observe;
      disconnect() {}
    });
    viewport.scrollHeight = 2000;
    viewport.innerHeight = 1000;
    viewport.scrollY = 0;
    installViewport();
    // The sentinel is inside a padded container. Model its target separately
    // from the physical bottom, as confirmed by the real-browser geometry probe.
    scrollIntoView = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {
      viewport.scrollY = viewport.scrollHeight - viewport.innerHeight - 32;
    });
    scrollTo = vi.spyOn(window, "scrollTo").mockImplementation((options?: ScrollToOptions | number) => {
      if (typeof options === "object") viewport.scrollY = Math.max(0, Math.min(options.top ?? viewport.scrollY, viewport.scrollHeight - viewport.innerHeight));
    });
  });

  it("opens at the physical document bottom, not the sentinel above its padding", async () => {
    render(<Harness followKey="1" />);
    await flushFrame();

    expect(distanceFromBottom()).toBe(0);
  });

  it("does not write scroll position when already at the bottom", async () => {
    atBottom();
    render(<Harness followKey="1" />);
    await flushFrame();
    act(() => resizeTranscript());
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(0);
  });

  it.each([0.5, -30])("does not fight rounding or elastic overscroll at distance %s", async (distance) => {
    atBottom();
    viewport.scrollY -= distance;
    render(<Harness followKey="1" />);
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(distance);
  });

  it("cancels a queued resize correction on unmount", async () => {
    const { unmount } = render(<Harness followKey="1" />);
    await flushFrame();
    scrollTo.mockClear();

    viewport.scrollHeight += 60;
    act(() => resizeTranscript());
    unmount();
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(60);
  });

  it("follows while pinned and keeps following on updates", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    expect(distanceFromBottom()).toBe(0);

    scrollTo.mockClear();
    viewport.scrollHeight += 100;
    rerender(<Harness followKey="2" />);
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("suspends queued and new scroll corrections during selection and resumes following afterward", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    scrollTo.mockClear();

    viewport.scrollHeight += 60;
    act(() => resizeTranscript());
    rerender(<Harness followKey="2" paused />);
    act(() => resizeTranscript());
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(60);

    rerender(<Harness followKey="2" />);
    await flushFrame();

    expect(distanceFromBottom()).toBe(0);
  });

  it("stops following on an upward wheel inside the bottom slack", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    viewport.scrollY -= 50;
    fireEvent.wheel(window, { deltaY: -20 });
    scrollTo.mockClear();

    viewport.scrollHeight += 10;
    rerender(<Harness followKey="2" />);
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(60);
  });

  it("stops following when the reader uses the keyboard to scroll up", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    viewport.scrollY -= 20;
    fireEvent.keyDown(window, { key: "ArrowUp" });
    scrollTo.mockClear();

    rerender(<Harness followKey="2" />);
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(20);
  });

  it("re-checks follow intent in the animation frame so scrolling away wins", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    scrollTo.mockClear();
    viewport.scrollHeight += 10;
    rerender(<Harness followKey="2" />);

    viewport.scrollY -= 60;
    fireEvent.wheel(window, { deltaY: -20 });
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(70);
  });

  it("keeps following when a downward scroll event arrives after the next prompt grows the page", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    viewport.scrollY -= 2;
    fireEvent.scroll(window);
    atBottom();

    viewport.scrollHeight += 180;
    rerender(<Harness followKey="2" />);
    fireEvent.scroll(window);
    await flushFrame();

    expect(distanceFromBottom()).toBe(0);
  });

  it("keeps following when the viewport shrinks", async () => {
    render(<Harness followKey="1" />);
    await flushFrame();

    viewport.innerHeight -= 200;
    fireEvent.resize(window);
    await flushFrame();

    expect(distanceFromBottom()).toBe(0);
  });

  it("does not follow after dragging the scrollbar up away from the latest reply", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();

    viewport.scrollY -= 200;
    fireEvent.scroll(window);
    viewport.scrollHeight += 100;
    rerender(<Harness followKey="2" />);
    await flushFrame();

    expect(distanceFromBottom()).toBe(300);
  });

  it("keeps following while the reader uses ArrowUp in the composer", async () => {
    const view = (followKey: string) => <><Harness followKey={followKey} /><textarea aria-label="Prompt" /></>;
    const { rerender, getByRole } = render(view("1"));
    await flushFrame();

    fireEvent.keyDown(getByRole("textbox"), { key: "ArrowUp" });
    viewport.scrollHeight += 150;
    rerender(view("2"));
    await flushFrame();

    expect(distanceFromBottom()).toBe(0);
  });

  it("resumes following once the reader returns to the bottom", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    viewport.scrollY -= 50;
    fireEvent.wheel(window, { deltaY: -20 });
    scrollTo.mockClear();
    rerender(<Harness followKey="2" />);
    await flushFrame();
    expect(scrollTo).not.toHaveBeenCalled();

    atBottom();
    fireEvent.scroll(window);
    viewport.scrollHeight += 10;
    rerender(<Harness followKey="3" />);
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("observes main padding changes at the border box and follows them", async () => {
    const { getByRole } = render(<main><Harness followKey="1" /></main>);
    await flushFrame();
    expect(observe).toHaveBeenCalledWith(getByRole("main"), { box: "border-box" });
    scrollTo.mockClear();

    viewport.scrollHeight += 60;
    act(() => resizeTranscript());
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("follows delayed transcript layout growth without another message update", async () => {
    render(<Harness followKey="1" />);
    await flushFrame();
    scrollTo.mockClear();

    viewport.scrollHeight += 600;
    act(() => resizeTranscript());
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("keeps following when a scroll from the previous layout arrives after growth", async () => {
    render(<Harness followKey="1" />);
    await flushFrame();

    viewport.scrollHeight += 180;
    fireEvent.scroll(window);
    act(() => resizeTranscript());
    await flushFrame();

    expect(distanceFromBottom()).toBe(0);
  });

  it("coalesces resize notifications and message updates into one correction", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    scrollTo.mockClear();
    scrollIntoView.mockClear();

    viewport.scrollHeight += 60;
    act(() => { resizeTranscript(); resizeTranscript(); });
    rerender(<Harness followKey="2" />);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("lets upward reader input cancel a queued resize correction", async () => {
    render(<Harness followKey="1" />);
    await flushFrame();
    scrollTo.mockClear();

    viewport.scrollHeight += 60;
    act(() => resizeTranscript());
    viewport.scrollY -= 20;
    fireEvent.wheel(window, { deltaY: -20 });
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(80);
  });

  it("repositions the latest reply when the composer height changes", async () => {
    const { rerender } = render(<Harness followKey="1" footerHeight={100} />);
    await flushFrame();
    scrollTo.mockClear();

    viewport.scrollHeight += 100;
    rerender(<Harness followKey="1" footerHeight={200} />);
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("does not follow composer height changes after the reader scrolls up", async () => {
    const { rerender } = render(<Harness followKey="1" footerHeight={100} />);
    await flushFrame();
    viewport.scrollY -= 50;
    fireEvent.wheel(window, { deltaY: -20 });
    scrollTo.mockClear();

    viewport.scrollHeight += 100;
    rerender(<Harness followKey="1" footerHeight={200} />);
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(150);
  });

  it("does not follow delayed layout growth after the reader scrolls up", async () => {
    render(<Harness followKey="1" />);
    await flushFrame();
    viewport.scrollY -= 50;
    fireEvent.wheel(window, { deltaY: -20 });
    scrollTo.mockClear();

    viewport.scrollHeight += 600;
    act(() => resizeTranscript());
    await flushFrame();

    expect(scrollTo).not.toHaveBeenCalled();
    expect(distanceFromBottom()).toBe(650);
  });

  it("pins a newly selected session after scrolling up in the previous one", async () => {
    const { rerender } = render(<Harness followKey="1" />);
    await flushFrame();
    viewport.scrollY -= 300;
    fireEvent.wheel(window, { deltaY: -300 });
    scrollTo.mockClear();

    rerender(<Harness sessionId="another-session" followKey="1" />);
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });

  it("keeps following updates after StrictMode replays mount effects", async () => {
    const { rerender } = render(<StrictMode><Harness followKey="1" /></StrictMode>);
    await flushFrame();
    scrollTo.mockClear();

    viewport.scrollHeight += 60;
    rerender(<StrictMode><Harness followKey="2" /></StrictMode>);
    await flushFrame();

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(distanceFromBottom()).toBe(0);
  });
});
