import { selectPlugins } from "../stores/chat-selectors.js";
import { useMemo, type ReactNode } from "react";
import { diffViewerPlugin } from "@manuelselch/pi-plugin-diff-viewer";
import { tokenUsagePlugin } from "@manuelselch/pi-plugin-token-usage";
import { fileViewerPlugin } from "@manuelselch/pi-plugin-file-viewer";
import { browserPlugin } from "@manuelselch/pi-plugin-browser";
import { attachmentsPlugin } from "@manuelselch/pi-plugin-attachments";
import { chimesPlugin } from "@manuelselch/pi-plugin-chimes";
import { folderOpeningPlugin } from "@manuelselch/pi-plugin-folder-opening";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { useAppController } from "../AppControllerContext.js";
import { useComposerFocusReturn } from "../../hooks/composer-focus.js";
import { PluginProvider } from "./PluginProvider.js";

import { loadPluginUIs } from "./load-plugin-ui.js";

const plugins = await loadPluginUIs([folderOpeningPlugin, chimesPlugin, diffViewerPlugin, tokenUsagePlugin, fileViewerPlugin, browserPlugin, attachmentsPlugin]);

/** Explicit browser registration and implementations of the shell capabilities. */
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
  return <PluginProvider plugins={plugins} host={host}>{children}</PluginProvider>;
}
