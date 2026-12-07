import { useCallback, type ReactNode } from "react";
import type { PluginUI } from "@manuelselch/pi-sdk/plugins";
import { FileActionsProvider } from "../../features/chat/markdown/stores/FileActions.js";
import { usePluginFileLink } from "./PluginProvider.js";
import { useSidePanel } from "./SidePanelProvider.js";

async function unavailable() {
  throw new Error("No file viewer is available.");
}

/** The shell supplies panel navigation; the plugin owns file navigation and state. */
export function PluginFileActionsProvider({children}: {children: ReactNode}) {
  const useFileLink = usePluginFileLink();
  if (!useFileLink) return <FileActionsProvider openFile={unavailable}>{children}</FileActionsProvider>;
  return <FileLinkBinding useFileLink={useFileLink}>{children}</FileLinkBinding>;
}

function FileLinkBinding({useFileLink, children}: {useFileLink: NonNullable<PluginUI["useFileLink"]>; children: ReactNode}) {
  const panel = useSidePanel();
  const action = useFileLink({openPanel: panel.openPanel});
  const openFile = useCallback(async (sessionId: string, path: string, line?: number, endLine?: number) => {
    if (!action) return unavailable();
    await action({sessionId, path, ...(line !== undefined ? {line} : {}), ...(endLine !== undefined ? {endLine} : {})});
  }, [action]);
  return <FileActionsProvider openFile={openFile}>{children}</FileActionsProvider>;
}
