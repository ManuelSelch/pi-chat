import { selectPlugins } from "../stores/chat-selectors.js";
import { useCallback, useMemo, type ReactNode } from "react";
import type { Plugin, PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { pluginCatalog } from "../../../generated/plugin-catalog-web.js";
import { useAppController } from "../AppControllerContext.js";
import { useComposerFocusReturn } from "../../hooks/composer-focus.js";
import { loadPluginUIs } from "./load-plugin-ui.js";
import { ManagedPlugins } from "./ManagedPlugins.js";
import { usePluginFileActions } from "./PluginProvider.js";
import { FileActionsProvider } from "../../features/chat/markdown/stores/FileActions.js";
import type { BrowserPluginEntry, PluginSnapshot } from "./browser-plugin-manager.js";

interface CatalogEntry extends Omit<BrowserPluginEntry, "load"> { load?: () => Promise<{ plugin: Plugin<ReactNode> }> }
const catalog: readonly BrowserPluginEntry[] = (pluginCatalog as readonly CatalogEntry[]).map(entry => ({
  ...entry,
  load: entry.load ? async () => {
    const module = await entry.load!();
    const loaded = await loadPluginUIs([module.plugin]);
    if (!loaded[0]) throw new Error("Plugin web entry did not provide UI.");
    return loaded[0];
  } : undefined,
}));

function PluginFileActions({ children }: { children: ReactNode }) {
  const openFile = usePluginFileActions();
  return <FileActionsProvider openFile={openFile}>{children}</FileActionsProvider>;
}

/** Catalog metadata is available before any browser activation executes. */
export function RegisteredPlugins({ children }: { children: ReactNode }) {
  const chat = useAppController(selectPlugins);
  const sessions = useMemo(() => chat.app.tabs.map(({ sessionId, status }) => ({ sessionId, status })), [chat.app.tabs]);
  const host = useMemo<PluginUIHost>(() => ({
    sessions,
    activeSessionId: chat.app.activeSessionId || null,
    connected: chat.app.connection === "open",
    projectPath: chat.state.projectPath || undefined,
    request: chat.request,
    createSession: chat.createAndFocusSession,
    useOverlayFocus: useComposerFocusReturn,
  }), [sessions, chat.app.activeSessionId, chat.app.connection, chat.state.projectPath, chat.request, chat.createAndFocusSession]);
  const connect = useCallback((listener: (snapshot: PluginSnapshot, connected: boolean) => void) => chat.request(async client => {
    let previous: PluginSnapshot | undefined;
    let wasConnected: boolean | undefined;
    const update = () => {
      const state = client.getState();
      const connected = state.connection.phase === "ready";
      if (state.plugins === previous && connected === wasConnected) return;
      previous = state.plugins;
      wasConnected = connected;
      listener(state.plugins, connected);
    };
    const stop = client.subscribe(update);
    update();
    return stop;
  }), [chat.request]);
  const operate = useCallback((id: string, operation: "enable" | "disable" | "restart") => chat.request(client => {
    if (operation === "enable") return client.enablePlugin(id);
    if (operation === "disable") return client.disablePlugin(id);
    return client.restartPlugin(id);
  }), [chat.request]);
  return <ManagedPlugins catalog={catalog} host={host} endpoint={chat.serverEndpoint.endpoint} connect={connect} operate={operate}><PluginFileActions>{children}</PluginFileActions></ManagedPlugins>;
}
