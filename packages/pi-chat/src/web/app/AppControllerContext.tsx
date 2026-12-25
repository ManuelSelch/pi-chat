import { createContext, useContext, useState, type ReactNode } from "react";
import { usePiChatStore } from "./hooks/use-pi-chat.js";
import { useChatSelector } from "./hooks/use-chat-selector.js";
import type { ChatSnapshot, ChatStore } from "./stores/chat-store.js";
import { AppThemeProvider } from "../lib/theme/AppThemeProvider.js";
import { SessionDraftProvider } from "../features/sessions/drafts/stores/SessionDraftProvider.js";
import { selectReplacement } from "./stores/chat-selectors.js";
import { ServerProfilesProvider } from "./ServerProfilesContext.js";
import { defaultWorkspaceEndpoint } from "../features/settings/server/lib/endpoint-store.js";
import { loadServers } from "../features/settings/server/lib/servers-store.js";

export type AppController = ChatSnapshot;
const AppControllerContext = createContext<ChatStore | undefined>(undefined);

export function AppControllerProvider({ children }: { children: ReactNode }) {
  const [servers] = useState(() => loadServers(window.location.protocol));
  const [local] = useState(() => {
    const { host, hostname } = new URL(defaultWorkspaceEndpoint().endpoint);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
    const name = loopback ? (window.__piChatDesktop || navigator.platform.startsWith("Mac") ? "This Mac" : "This machine") : host;
    return { name, remote: !loopback };
  });
  const store = usePiChatStore(servers.selected);
  const replacement = useChatSelector(store, selectReplacement);
  return (
    <AppControllerContext.Provider value={store}>
      <AppThemeProvider>
        <ServerProfilesProvider servers={servers} local={local}>
          <SessionDraftProvider handover={replacement}>{children}</SessionDraftProvider>
        </ServerProfilesProvider>
      </AppThemeProvider>
    </AppControllerContext.Provider>
  );
}

const identity = (snapshot: ChatSnapshot) => snapshot;
export function useAppController<T = ChatSnapshot>(select: (snapshot: ChatSnapshot) => T = identity as (snapshot: ChatSnapshot) => T): T {
  const store = useContext(AppControllerContext);
  if (!store) throw new Error("useAppController must be used inside AppControllerProvider");
  return useChatSelector(store, select);
}
