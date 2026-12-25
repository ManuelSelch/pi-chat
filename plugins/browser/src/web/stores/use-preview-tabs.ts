import { useMemo } from "react";
import type { PluginSidePanelTabs } from "@manuelselch/pi-sdk/plugins";
import { useBrowser } from "./BrowserProvider.js";

type PreviewTabs = PluginSidePanelTabs & Required<Pick<PluginSidePanelTabs, "close">>;

export function usePreviewTabs(): PreviewTabs {
  const browser = useBrowser();
  return useMemo(() => {
    const { previews, openIds, activeId, reveal } = browser.state;
    return {
      tabs: openIds.flatMap(id => {
        const preview = previews.get(id);
        return preview ? [{ id, label: preview.name }] : [];
      }),
      activeId, reveal, select: browser.select, close: browser.close,
      launchers: browser.sessionId ? [
        ...[...previews.values()].filter(preview => !openIds.includes(preview.id)).map(preview => ({ id: preview.id, label: preview.name, run: () => browser.launch(preview.id) })),
        { id: "open-url", label: "Open URL…", run: () => { browser.openDialog(); return false as const; } },
      ] : [],
    };
  }, [browser]);
}
