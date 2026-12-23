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
  const lastScrollYRef = useRef(0);
  const frameRef = useRef<number | null>(null);

  const schedule = useCallback(() => {
    if (paused || frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      // Reader intent can change after either an update or a resize notification.
      if (!shouldFollowRef.current) return;
      scrollToBottom();
      lastScrollYRef.current = window.scrollY;
    });
  }, [paused]);

  useLayoutEffect(() => {
    if (previousSessionIdRef.current !== sessionId) {
      previousSessionIdRef.current = sessionId;
      shouldFollowRef.current = true;
      // Opening is navigation, not a request to preserve the previous page's
      // position. Pin before scroll measurements can mistake it for reader intent.
      scrollToBottom();
      lastScrollYRef.current = window.scrollY;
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
    function handleResize(): void {
      if (shouldFollowRef.current) schedule();
    }
    const observer = new ResizeObserver(handleResize);
    observer.observe(transcript);
    const main = transcript.closest("main");
    if (main) observer.observe(main, { box: "border-box" });
    window.addEventListener("resize", handleResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [schedule]);

  useEffect(() => {
    // Position alone cannot end following in compact mode: a burst of collapsed
    // tool calls barely grows the page, so the reader stays inside the follow
    // slack and every update pulls them back. Real input intent ends it instead.
    function release(): void {
      shouldFollowRef.current = false;
    }
    function handleScroll(): void {
      const y = window.scrollY;
      const movedUp = y < lastScrollYRef.current;
      lastScrollYRef.current = y;
      const distance = distanceFromBottom();
      if (distance <= REPIN_THRESHOLD_PX) shouldFollowRef.current = true;
      // Content can grow before a pending scroll event is delivered. A larger
      // bottom gap alone doesn't mean the reader moved away from the latest reply.
      else if (movedUp && distance > FOLLOW_THRESHOLD_PX) release();
    }
    function handleWheel(event: WheelEvent): void {
      if (event.deltaY < 0) release();
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select"))) return;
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
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, []);

  return bottomRef;
}
