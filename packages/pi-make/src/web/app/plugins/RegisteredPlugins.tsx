import { useWorkspaceNavigation } from "../overlays/WorkspaceNavigationContext.js";
import { selectPlugins } from "../stores/chat-selectors.js";
import { useCallback, useMemo, useRef, type ReactNode } from "react";
import type { Plugin, PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { pluginCatalog } from "../../../generated/plugin-catalog-web.js";
import { useAppController } from "../AppControllerContext.js";
import { focusComposer, useComposerFocusReturn } from "../../hooks/composer-focus.js";
import { loadPluginUIs } from "./load-plugin-ui.js";
import { ManagedPlugins } from "./ManagedPlugins.js";
import { useWorkspaceConnectionController, WorkspaceConnectionContext } from "../WorkspaceConnectionContext.js";
import { desktopFolderPicker } from "./desktop-folder-picker.js";
import { useSeedSessionDraft } from "../../features/sessions/drafts/stores/SessionDraftProvider.js";
import type { BrowserPluginEntry, PluginSnapshot } from "./browser-plugin-manager.js";

interface CatalogEntry extends Omit<BrowserPluginEntry, "load"> { load?: () => Promise<{ plugin: Plugin<ReactNode> }> }
const catalog: readonly BrowserPluginEntry[] = (pluginCatalog as readonly CatalogEntry[]).map(entry => ({
  ...entry,
  load: entry.load ? async webBuild => {
    const module = webBuild ? await (await import("./load-web-build.js")).loadWebBuild(webBuild) : { ...await entry.load!(), css: undefined };
    if (module.plugin.id !== entry.id) throw new Error("Plugin web entry identity mismatch.");
    const loaded = await loadPluginUIs([module.plugin]);
    if (!loaded[0]) throw new Error("Plugin web entry did not provide UI.");
    return { ...loaded[0], css: module.css };
  } : undefined,
}));

/** Catalog metadata is available before any browser activation executes. */
export function RegisteredPlugins({ children }: { children: ReactNode }) {
  const chat = useAppController(selectPlugins);
  const { request } = chat;
  const seedSessionDraft = useSeedSessionDraft();
  const navigation = useWorkspaceNavigation();
  const pluginDrafts = useRef(false);
  const hasPluginDrafts = useCallback(() => pluginDrafts.current, []);
  const reportDrafts = useCallback((present: boolean) => { pluginDrafts.current = present; }, []);
  const connection = useWorkspaceConnectionController(hasPluginDrafts);
  const workspaceConnection = connection?.capability;
  const sessions = useMemo(() => chat.app.tabs.map(({ sessionId, status }) => ({ sessionId, status })), [chat.app.tabs]);
  const host = useMemo<PluginUIHost>(() => ({
    sessions,
    serverEndpoint: chat.serverEndpoint.endpoint,
    workspaceConnection,
    activeSessionId: chat.app.activeSessionId || null,
    connected: chat.app.connection === "open",
    projectPath: chat.state.projectPath || undefined,
    request,
    createSession: chat.createAndFocusSession,
    openLocalFolderSession: desktopFolderPicker(chat.serverEndpoint.endpoint, request, chat.createAndFocusSession),
    focusSession: chat.focusTab,
    seedSessionDraft,
    openSavedSession: chat.openSession,
    focusComposer: () => { focusComposer(); },
    useOverlayFocus: useComposerFocusReturn,
    openQuickSwitcher: (query = "") => navigation.set({ query }),
  }), [navigation, sessions, workspaceConnection, chat.serverEndpoint.endpoint, chat.app.activeSessionId, chat.app.connection, chat.state.projectPath, request, chat.createAndFocusSession, chat.focusTab, chat.openSession, seedSessionDraft]);
  const connect = useCallback((listener: (snapshot: PluginSnapshot, connected: boolean, canRescan: boolean) => void) => request(async client => {
    let previous: PluginSnapshot | undefined;
    let wasConnected: boolean | undefined;
    let couldRescan: boolean | undefined;
    const update = () => {
      const state = client.getState();
      const connected = state.connection.phase === "ready";
      const canRescan = state.capabilities.includes("plugin.rescan");
      if (state.plugins === previous && connected === wasConnected && canRescan === couldRescan) return;
      previous = state.plugins;
      wasConnected = connected;
      couldRescan = canRescan;
      listener(state.plugins, connected, canRescan);
    };
    const stop = client.subscribe(update);
    update();
    return stop;
  }), [request]);
  const operate = useCallback((id: string, operation: "enable" | "disable" | "restart" | "rebuild") => request(client => {
    if (operation === "enable") return client.enablePlugin(id);
    if (operation === "disable") return client.disablePlugin(id);
    return client.restartPlugin(id, { rebuild: operation === "rebuild" });
  }), [request]);
  const rescan = useCallback(() => request(client => client.rescanPlugins()), [request]);
  const rollback = useCallback((id: string, token: string) => request(client => client.restartPlugin(id, { rollbackWebBuild: token })), [request]);
  const server = new URL(chat.serverEndpoint.endpoint);
  const localAssets = server.host === window.location.host && server.pathname === "/ws" && (server.protocol === "wss:") === (window.location.protocol === "https:");
  return <WorkspaceConnectionContext.Provider value={connection}>
    <ManagedPlugins catalog={catalog} host={host} endpoint={chat.serverEndpoint.endpoint} connect={connect} operate={operate} rescan={rescan}
      rollback={localAssets ? rollback : undefined} onDraftPresence={reportDrafts}>{children}</ManagedPlugins>
  </WorkspaceConnectionContext.Provider>;
}
