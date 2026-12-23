import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

// Slack while following; re-pinning after the reader takes over requires
// actually reaching the bottom, so a small nudge up is not undone by the next
// event.
const FOLLOW_THRESHOLD_PX = 96;
const REPIN_THRESHOLD_PX = 4;

function distanceFromBottom(): number {
  const { documentElement } = document;
  return documentElement.scrollHeight - window.scrollY - window.innerHeight;
}

function scrollToBottom(): void {
  // Use the same physical bottom as the scroll listener. Aligning the sentinel
  // inside the padded transcript instead moves a reader at the bottom upward.
  // Also leave subpixel rounding and elastic overscroll to the browser.
  if (distanceFromBottom() <= 1) return;
  window.scrollTo({ top: Math.max(0, document.documentElement.scrollHeight - window.innerHeight), behavior: "instant" });
}

export function useAutoScroll({ sessionId, followKey, footerHeight, paused = false }: { sessionId: string; followKey: string; footerHeight: number; paused?: boolean }) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const shouldFollowRef = useRef(true);
  const previousSessionIdRef = useRef<string | null>(null);
  const frameRef = useRef<number | null>(null);

  const schedule = useCallback(() => {
    if (paused || frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      // Reader intent can change after either an update or a resize notification.
      if (shouldFollowRef.current) scrollToBottom();
    });
  }, [paused]);

  useLayoutEffect(() => {
    if (previousSessionIdRef.current !== sessionId) {
      previousSessionIdRef.current = sessionId;
      shouldFollowRef.current = true;
      // Opening is navigation, not a request to preserve the previous page's
      // position. Pin before scroll measurements can mistake it for reader intent.
      scrollToBottom();
    }

    if (shouldFollowRef.current) schedule();
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [sessionId, followKey, footerHeight, schedule]);

  useLayoutEffect(() => {
    // Lazy content and the main area's composer padding can grow after the
    // message update's frame. Follow both without overriding reader opt-out.
    const transcript = bottomRef.current?.parentElement;
    if (!transcript) return;
    const observer = new ResizeObserver(() => {
      if (shouldFollowRef.current) schedule();
    });
    observer.observe(transcript);
    const main = transcript.closest("main");
    if (main) observer.observe(main, { box: "border-box" });
    return () => observer.disconnect();
  }, [schedule]);

  useEffect(() => {
    // Position alone cannot end following in compact mode: a burst of collapsed
    // tool calls barely grows the page, so the reader stays inside the follow
    // slack and every update pulls them back. Real input intent ends it instead.
    function release(): void {
      shouldFollowRef.current = false;
    }
    let lastScrollY = window.scrollY;
    function handleScroll(): void {
      const y = window.scrollY;
      const distance = distanceFromBottom();
      // A late scroll event can see new content below the old bottom. Only
      // upward movement is evidence that the reader scrolled away.
      if (distance <= REPIN_THRESHOLD_PX) shouldFollowRef.current = true;
      else if (y < lastScrollY && distance > FOLLOW_THRESHOLD_PX) shouldFollowRef.current = false;
      lastScrollY = y;
    }
    function handleWheel(event: WheelEvent): void {
      if (event.deltaY < 0) release();
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "ArrowUp" || event.key === "PageUp" || event.key === "Home") release();
    }
    let lastTouchY: number | null = null;
    function handleTouchStart(event: TouchEvent): void {
      lastTouchY = event.touches[0]?.clientY ?? null;
    }
    function handleTouchMove(event: TouchEvent): void {
      const y = event.touches[0]?.clientY ?? null;
      if (y !== null && lastTouchY !== null && y > lastTouchY) release();
      lastTouchY = y;
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, []);

  return bottomRef;
}
