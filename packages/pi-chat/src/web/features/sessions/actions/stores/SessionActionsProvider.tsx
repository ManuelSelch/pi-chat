import { selectNavigation } from "../../../../app/stores/chat-selectors.js";
import { createContext, useContext, useRef, type ReactNode } from "react";
import { useWorkspaceConnection } from "../../../../app/WorkspaceConnectionContext.js";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { atHome } from "../../../../app/stores/app-state.js";
import { usePluginCommands, usePluginDraftPresence } from "../../../../app/plugins/PluginProvider.js";
import { useOverlays } from "../../../../app/overlays/OverlayController.js";
import { hasSavedSession } from "../../inbox/utils/inbox-model.js";
import { buildSessionActions, type SessionAction, type SessionActionState } from "../utils/session-actions.js";

const SessionActionsContext = createContext<{ actions: SessionAction[] } | undefined>(undefined);

/** Composer and Quick Switcher share actions; Inbox owns lifecycle errors. */
export function SessionActionsProvider({ children }: { children: ReactNode }) {
  const chat = useAppController(selectNavigation);
  const overlays = useOverlays();
  const pluginCommands = usePluginCommands("menus");
  const connection = useWorkspaceConnection();
  const commands: readonly SessionAction[] = connection?.target.switched ? [...pluginCommands, {
    id: "return-to-workspace-server",
    name: `Back to ${connection.capability.homeLabel}`,
    description: "Reconnect to the original workspace server",
    keywords: ["server", "local", "connection"],
    run: () => { void connection.capability.select(null).catch(() => undefined); },
  }] : pluginCommands;
  const hasPluginDraft = usePluginDraftPresence();
  const state: SessionActionState = {
    sessionId: atHome(chat.app) ? "" : chat.app.activeSessionId,
    projectPath: chat.state.projectPath || undefined,
    sessionPath: hasSavedSession(chat.app.catalogue, chat.state.sessionPath) ? chat.state.sessionPath : undefined,
    connected: chat.app.connection === "open",
    busy: chat.state.status !== "idle",
  };
  const latest = useRef(state);
  latest.current = state;
  const actions = buildSessionActions(state, {
    newSession: chat.newSession,
    closeSession: () => chat.closeView({ preserveDraft: hasPluginDraft }),
    parkSession: id => { void chat.inbox.park(id); },
    archiveSession: (_sessionId, path) => { void chat.inbox.archive(path); },
    openSettings: () => { if (overlays.projectsPresentation === "drawer") overlays.close("projects"); overlays.openSettings(); },
  }, () => latest.current, commands);
  return <SessionActionsContext.Provider value={{ actions }}>{children}</SessionActionsContext.Provider>;
}

export function useSessionActions() {
  const value = useContext(SessionActionsContext);
  if (!value) throw new Error("useSessionActions must be used inside SessionActionsProvider");
  return value;
}
