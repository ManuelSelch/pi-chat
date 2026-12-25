import { useCallback, useState, type ReactNode } from "react";
import type { PluginFileLink, PluginFileLinkContext } from "@manuelselch/pi-sdk/plugins";
import { FileActionsProvider } from "../../features/chat/markdown/stores/FileActions.js";
import { BridgeOutlet, Channel, useChannel } from "./plugin-bridge.js";
import { PluginFileLinkBridge, usePluginFileLinkTarget } from "./PluginProvider.js";
import { useSidePanel } from "./SidePanelProvider.js";

type FileLinkAction = (link: PluginFileLink) => Promise<void>;

async function unavailable() {
  throw new Error("No file viewer is available.");
}

/**
 * The shell supplies panel navigation and presents failures; the plugin owns file
 * navigation and state. The plugin hook is bridged into its own provider, so the
 * shell never has to be nested inside optional plugin providers.
 */
export function PluginFileActionsProvider({children, agentViewVisible = true}: {children: ReactNode; agentViewVisible?: boolean}) {
  const target = usePluginFileLinkTarget();
  const panel = useSidePanel();
  const [channel] = useState(() => new Channel<FileLinkAction | null>(null));
  const publish = useCallback((value: FileLinkAction | null) => channel.set(value), [channel]);
  const action = useChannel(channel);
  const openFile = useCallback(async (sessionId: string, path: string, line?: number, endLine?: number) => {
    if (!action) return unavailable();
    await action({sessionId, path, ...(line !== undefined ? {line} : {}), ...(endLine !== undefined ? {endLine} : {})});
  }, [action]);
  const context: PluginFileLinkContext = { openPanel: panel.openPanel, openBesideChat: panel.openBesideChat, viewSessionId: agentViewVisible ? panel.viewSessionId : null };
  return <FileActionsProvider openFile={openFile}>
    {target && <BridgeOutlet bridge={target.bridge} render={() => <PluginFileLinkBridge useFileLink={target.plugin.ui.useFileLink!} context={context} publish={publish}/>} />}
    {children}
  </FileActionsProvider>;
}
