import { useEffect, useState } from "react";
import type { ChatState } from "../../../../app/stores/chat-state.js";

const PRESENTATION_INTERVAL_MS = 50;

/** A bounded visual projection only: SDK drafts remain immediate and authoritative. */
export function useStreamingDraft(sessionId: string, draft: ChatState["draft"]): ChatState["draft"] {
  const [presented, setPresented] = useState(() => ({ sessionId, draft, updatedAt: Date.now() }));
  const sameRun = presented.sessionId === sessionId && presented.draft?.runId === draft?.runId;

  // Reset during render so navigation, a new run and finalization never paint
  // another run's partial. React retries this component before committing it.
  if (!sameRun) setPresented({ sessionId, draft, updatedAt: Date.now() });

  useEffect(() => {
    if (!sameRun || draft === presented.draft) return;
    // New chunks replace the pending value, but never move its fixed deadline:
    // continuous output is throttled, not debounced until the model pauses.
    const remaining = Math.max(0, PRESENTATION_INTERVAL_MS - (Date.now() - presented.updatedAt));
    const timer = setTimeout(() => setPresented({ sessionId, draft, updatedAt: Date.now() }), remaining);
    return () => clearTimeout(timer);
  }, [sessionId, draft, presented, sameRun]);

  return sameRun ? presented.draft : draft;
}
