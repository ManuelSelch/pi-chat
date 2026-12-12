import { useLayoutEffect, useRef, useState } from "react";

/** Leave native selection in charge; only pause work that can move its text. */
export function useTranscriptSelection(sessionId: string, connected: boolean) {
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [heldSession, setHeldSession] = useState<string | null>(null);

  useLayoutEffect(() => {
    const transcript = transcriptRef.current;
    if (!transcript || !connected) return;
    let mouseDown = false;

    const update = () => {
      const selection = document.getSelection();
      const hasRange = selection && !selection.isCollapsed && selection.rangeCount > 0
        && selection.getRangeAt(0).intersectsNode(transcript);
      setHeldSession(mouseDown || hasRange ? sessionId : null);
    };

    function start(event: MouseEvent): void {
      if (event.button !== 0) return;
      mouseDown = true;
      update();
    }

    function end(): void {
      if (!mouseDown) return;
      mouseDown = false;
      update();
    }

    transcript.addEventListener("mousedown", start);
    window.addEventListener("mouseup", end, true);
    window.addEventListener("dragend", end, true);
    window.addEventListener("blur", end);
    document.addEventListener("selectionchange", update);
    return () => {
      transcript.removeEventListener("mousedown", start);
      window.removeEventListener("mouseup", end, true);
      window.removeEventListener("dragend", end, true);
      window.removeEventListener("blur", end);
      document.removeEventListener("selectionchange", update);
      setHeldSession(null);
    };
  }, [sessionId, connected]);

  return { transcriptRef, paused: connected && heldSession === sessionId };
}
