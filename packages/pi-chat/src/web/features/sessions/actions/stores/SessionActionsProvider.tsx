import { selectNavigation } from "../../../../app/stores/chat-selectors.js";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import type { PluginSessionArchiveOption } from "@manuelselch/pi-sdk/plugins";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { atHome } from "../../../../app/stores/app-state.js";
import { usePluginCommands, usePluginDraftPresence, usePluginSessionArchiveOption } from "../../../../app/plugins/PluginProvider.js";
import { useOverlays } from "../../../../app/overlays/OverlayController.js";
import { hasSavedSession } from "../../inbox/utils/inbox-model.js";
import { sameSessionPath } from "../../utils/session-projection.js";
import { buildSessionActions, type SessionAction, type SessionActionState } from "../utils/session-actions.js";
import { ArchiveSessionDialog } from "../components/ArchiveSessionDialog.js";

interface ArchiveTarget {
  sessionId: string;
  projectPath?: string;
  path: string;
}

const SessionActionsContext = createContext<{ actions: SessionAction[]; archive(path: string): void } | undefined>(undefined);

/** Composer and Quick Switcher share actions; Inbox owns lifecycle errors. */
export function SessionActionsProvider({ children }: { children: ReactNode }) {
  const chat = useAppController(selectNavigation);
  const overlays = useOverlays();
  const commands = usePluginCommands("menus");
  const hasPluginDraft = usePluginDraftPresence();
  const resolveArchiveOption = usePluginSessionArchiveOption();
  const [archiveIntent, setArchiveIntent] = useState<{ target: ArchiveTarget; option: PluginSessionArchiveOption; checked: boolean }>();
  const checking = useRef(false);
  const state: SessionActionState = {
    sessionId: atHome(chat.app) ? "" : chat.app.activeSessionId,
    projectPath: chat.state.projectPath || undefined,
    sessionPath: hasSavedSession(chat.app.catalogue, chat.state.sessionPath) ? chat.state.sessionPath : undefined,
    connected: chat.app.connection === "open",
    busy: chat.state.status !== "idle",
  };
  const latest = useRef({ state, tabs: chat.app.tabs, pending: chat.inbox.pending });
  latest.current = { state, tabs: chat.app.tabs, pending: chat.inbox.pending };
  const liveTarget = (path: string) => {
    const { state: current, tabs } = latest.current;
    if (current.sessionId && sameSessionPath(current.sessionPath, path)) {
      return { sessionId: current.sessionId, projectPath: current.projectPath, busy: current.busy };
    }
    const tab = tabs.find(item => sameSessionPath(item.sessionPath, path));
    return tab && { sessionId: tab.sessionId, projectPath: tab.projectPath, busy: tab.status !== "idle" };
  };
  const canArchive = (target: ArchiveTarget) => {
    const live = liveTarget(target.path);
    return latest.current.state.connected && !latest.current.pending && live?.sessionId === target.sessionId && live.projectPath === target.projectPath && !live.busy;
  };
  const intent = archiveIntent && canArchive(archiveIntent.target) ? archiveIntent : undefined;
  if (archiveIntent && !intent) setArchiveIntent(undefined);

  const requestArchive = async (path: string) => {
    if (checking.current || intent || latest.current.pending || !latest.current.state.connected) return;
    const live = liveTarget(path);
    if (!resolveArchiveOption || !live) { void chat.inbox.archive(path); return; }
    const target = { path, ...live };
    if (!canArchive(target)) return;
    checking.current = true;
    try {
      const option = await resolveArchiveOption(target.sessionId);
      if (!canArchive(target)) return;
      if (option) setArchiveIntent({ target, option, checked: false });
      else void chat.inbox.archive(path);
    } finally { checking.current = false; }
  };
  const actions = buildSessionActions(state, {
    newSession: chat.newSession,
    closeSession: () => chat.closeView({ preserveDraft: hasPluginDraft }),
    parkSession: id => { void chat.inbox.park(id); },
    archiveSession: (_sessionId, path) => { void requestArchive(path); },
    openSettings: () => { if (overlays.projectsPresentation === "drawer") overlays.close("projects"); overlays.openSettings(); },
  }, () => latest.current.state, commands);
  return <SessionActionsContext.Provider value={{ actions, archive: path => { void requestArchive(path); } }}>
    {children}
    <ArchiveSessionDialog optionLabel={intent?.option.label} checked={intent?.checked ?? false}
      onCheckedChange={checked => setArchiveIntent(current => current && { ...current, checked })}
      onClose={() => setArchiveIntent(undefined)} onArchive={() => {
        setArchiveIntent(undefined);
        if (!intent || !canArchive(intent.target)) return;
        if (intent.checked) void chat.inbox.archive(intent.target.path, intent.option.archive);
        else void chat.inbox.archive(intent.target.path);
      }} />
  </SessionActionsContext.Provider>;
}

export function useSessionActions() {
  const value = useContext(SessionActionsContext);
  if (!value) throw new Error("useSessionActions must be used inside SessionActionsProvider");
  return value;
}

/** Standalone session views keep the ordinary archive when the shell is not mounted. */
export function useSessionArchive(fallback: (path: string) => void) {
  return useContext(SessionActionsContext)?.archive ?? fallback;
}
