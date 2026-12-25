import { useLayoutEffect, useState } from "react";
import type { ChatState } from "../../../../app/stores/chat-state.js";

const PRESENTATION_INTERVAL_MS = 50;

type Transcript = Pick<ChatState, "sessionId" | "messages" | "draft">;

/** A bounded visual projection only: SDK drafts remain immediate and authoritative. */
export function useStreamingTranscript({ sessionId, messages, draft }: Transcript, paused: boolean): Transcript {
  const [presented, setPresented] = useState(() => ({ sessionId, messages, draft, updatedAt: Date.now() }));
  const sameSession = presented.sessionId === sessionId;
  const sameRun = sameSession && presented.draft?.runId === draft?.runId;

  // Hold history as well as the draft: finalization moves the draft into a
  // history row, which would unmount the text that the browser has selected.
  // Navigation always switches immediately, regardless of the previous view.
  const syncDraft = !sameSession || (!paused && !sameRun);
  const syncHistory = !paused && messages !== presented.messages;
  if (syncDraft || syncHistory) {
    setPresented({ sessionId, messages, draft: syncDraft ? draft : presented.draft, updatedAt: syncDraft ? Date.now() : presented.updatedAt });
  }

  useLayoutEffect(() => {
    if (paused || !sameRun || draft === presented.draft) return;
    // New chunks replace the pending value, but never move its fixed deadline:
    // continuous output is throttled, not debounced until the model pauses.
    const remaining = Math.max(0, PRESENTATION_INTERVAL_MS - (Date.now() - presented.updatedAt));
    const timer = setTimeout(() => setPresented({ sessionId, messages, draft, updatedAt: Date.now() }), remaining);
    return () => clearTimeout(timer);
  }, [sessionId, messages, draft, presented, sameRun, paused]);

  return presented;
}
