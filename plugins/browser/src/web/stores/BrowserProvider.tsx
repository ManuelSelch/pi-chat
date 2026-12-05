import { createContext, useContext, useState, type ReactNode } from "react";
import type { PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { previewUrl } from "../../domain/preview-url.js";

export interface PreviewState {
  address: string;
  url: string | null;
  revision: number;
  error: string | null;
}
const emptyPreview: PreviewState = { address: "", url: null, revision: 0, error: null };

function useBrowserStore(sessionId: string | null) {
  const [previews, setPreviews] = useState(new Map<string, PreviewState>());
  const update = (change: (state: PreviewState) => PreviewState) => {
    if (!sessionId) return;
    setPreviews(current => new Map(current).set(sessionId, change(current.get(sessionId) ?? emptyPreview)));
  };
  return {
    sessionId,
    preview: sessionId ? previews.get(sessionId) ?? emptyPreview : emptyPreview,
    openUrl: (targetSessionId: string, input: string, origin: string) => {
      const url = previewUrl(input, origin);
      setPreviews(current => {
        const previous = current.get(targetSessionId) ?? emptyPreview;
        return new Map(current).set(targetSessionId, { address: url, url, revision: previous.revision + 1, error: null });
      });
    },
    editAddress: (address: string) => update(state => ({ ...state, address, error: null })),
    navigate: (origin: string) => update(state => {
      try {
        const url = previewUrl(state.address, origin);
        return { address: url, url, revision: state.revision + 1, error: null };
      } catch (error) {
        return { ...state, error: (error as Error).message };
      }
    }),
    reload: () => update(state => state.url ? { ...state, revision: state.revision + 1 } : state),
    clear: () => update(() => emptyPreview),
  };
}
const Context = createContext<ReturnType<typeof useBrowserStore> | null>(null);

export function BrowserProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const value = useBrowserStore(host.activeSessionId);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useBrowser() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing browser provider");
  return value;
}
