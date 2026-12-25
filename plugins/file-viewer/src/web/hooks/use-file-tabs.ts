import { useMemo } from "react";
import type { PluginSidePanelTabs } from "@manuelselch/pi-sdk/plugins";
import { emptyState, makeScope, useFileViewer } from "../stores/FileViewerProvider.js";

export function useFileTabs(): PluginSidePanelTabs {
  const { host, states, selectTab, closeTab, keepTab } = useFileViewer();
  const scope = useMemo(() => makeScope(host.activeSessionId, host.projectPath), [host.activeSessionId, host.projectPath]);
  const { kept, preview, activeTab } = scope ? states[scope.key] ?? emptyState : emptyState;
  return useMemo(() => ({
    tabs: [...kept, ...(preview === null ? [] : [preview])].map(path => ({
      id: path, path, label: path.split("/").at(-1) || path, preview: path === preview,
    })),
    activeId: activeTab,
    select: id => { if (scope) selectTab(scope, id); },
    close: id => { if (scope) closeTab(scope, id); },
    keep: id => { if (scope) keepTab(scope, id); },
  }), [scope, kept, preview, activeTab, selectTab, closeTab, keepTab]);
}
