import { createContext, useContext, type ReactNode } from "react";
import { usePiChatStore } from "./hooks/use-pi-chat.js";
import { useChatSelector } from "./hooks/use-chat-selector.js";
import type { ChatSnapshot, ChatStore } from "./stores/chat-store.js";
import { AppThemeProvider } from "../lib/theme/AppThemeProvider.js";
import { SessionDraftProvider } from "../features/sessions/drafts/stores/SessionDraftProvider.js";
import { FileActionsProvider } from "../features/chat/markdown/stores/FileActions.js";

export type AppController = ChatSnapshot;
const AppControllerContext = createContext<ChatStore | undefined>(undefined);

export function AppControllerProvider({ children }: { children: ReactNode }) {
  const store = usePiChatStore();
  return (
    <AppControllerContext.Provider value={store}>
      <AppThemeProvider>
        <SessionDraftProvider><FileActionsProvider openFile={store.getSnapshot().openFile}>{children}</FileActionsProvider></SessionDraftProvider>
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
