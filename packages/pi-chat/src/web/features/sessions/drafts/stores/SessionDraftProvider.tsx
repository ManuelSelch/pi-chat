import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { SessionReplacement } from "../../../../app/stores/app-state.js";

interface DraftState { values: Record<string, string>; paths: Record<string, string> }
type WriteDrafts = React.Dispatch<React.SetStateAction<DraftState>>;
const DraftContext = createContext<{ state: DraftState; set: WriteDrafts } | undefined>(undefined);
const DraftWriteContext = createContext<WriteDrafts | undefined>(undefined);

/** Moves a draft from the replaced runtime/saved path onto the continuation. */
function transferDraft(state: DraftState, handover: SessionReplacement): DraftState {
  const sources = [handover.previousSessionPath ? `path:${handover.previousSessionPath}` : undefined, `runtime:${handover.previousSessionId}`].filter((key): key is string => key !== undefined);
  const source = sources.find(key => (state.values[key] ?? "") !== "");
  if (!source) return state;
  const target = handover.sessionPath ? `path:${handover.sessionPath}` : `runtime:${handover.sessionId}`;
  if (target === source || (state.values[target] ?? "") !== "") return state;
  const values = { ...state.values, [target]: state.values[source]! };
  delete values[`runtime:${handover.previousSessionId}`];
  return { values, paths: { ...state.paths, [handover.sessionId]: target } };
}

/** Page-lifetime ownership above the composer; parking never deletes a draft. */
export function SessionDraftProvider({ children, handover }: { children: ReactNode; handover?: SessionReplacement }) {
  const [state, set] = useState<DraftState>({ values: {}, paths: {} });
  const applied = useRef(0);
  useLayoutEffect(() => {
    if (!handover || handover.revision === applied.current) return;
    applied.current = handover.revision;
    set(previous => transferDraft(previous, handover));
  }, [handover]);
  return <DraftWriteContext.Provider value={set}><DraftContext.Provider value={{ state, set }}>{children}</DraftContext.Provider></DraftWriteContext.Provider>;
}

export function useSeedSessionDraft() {
  const set = useContext(DraftWriteContext);
  return useCallback((sessionId: string, text: string) => {
    if (!sessionId || !text) return;
    set?.(previous => {
      const key = previous.paths[sessionId] ?? `runtime:${sessionId}`;
      if (previous.values[key]) return previous;
      return { ...previous, values: { ...previous.values, [key]: text } };
    });
  }, [set]);
}

export function useHasSessionDrafts(): boolean {
  const drafts = useContext(DraftContext)?.state.values;
  return !!drafts && Object.values(drafts).some(Boolean);
}

export function useSessionDrafts(sessionId: string, path?: string) {
  const store = useContext(DraftContext);
  if (!store) throw new Error("Session drafts require SessionDraftProvider");
  const { state, set } = store;
  const key = path ? `path:${path}` : state.paths[sessionId] ?? `runtime:${sessionId}`;
  const input = state.values[key] ?? state.values[`runtime:${sessionId}`] ?? "";
  useLayoutEffect(() => {
    if (!path || !sessionId) return;
    set(previous => {
      if (previous.paths[sessionId] === key) return previous;
      const runtimeKey = `runtime:${sessionId}`;
      const values = { ...previous.values };
      values[key] ??= values[runtimeKey] ?? "";
      delete values[runtimeKey];
      return { values, paths: { ...previous.paths, [sessionId]: key } };
    });
  }, [path, sessionId, key, set]);
  return {
    key,
    input,
    setInput: (value: string) => set(previous => ({ ...previous, values: { ...previous.values, [key]: value } })),
  };
}
