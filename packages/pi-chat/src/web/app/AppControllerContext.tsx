import { createContext, useContext, type ReactNode } from "react";
import { usePiChatStore } from "./hooks/use-pi-chat.js";
import { useChatSelector } from "./hooks/use-chat-selector.js";
import type { ChatSnapshot, ChatStore } from "./stores/chat-store.js";
import { AppThemeProvider } from "../lib/theme/AppThemeProvider.js";
import { SessionDraftProvider } from "../features/sessions/drafts/stores/SessionDraftProvider.js";
import { selectReplacement } from "./stores/chat-selectors.js";

export type AppController = ChatSnapshot;
const AppControllerContext = createContext<ChatStore | undefined>(undefined);

export function AppControllerProvider({ children }: { children: ReactNode }) {
  const store = usePiChatStore();
  const replacement = useChatSelector(store, selectReplacement);
  return (
    <AppControllerContext.Provider value={store}>
      <AppThemeProvider>
        <SessionDraftProvider handover={replacement}>{children}</SessionDraftProvider>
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
