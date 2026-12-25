import { Text } from "@mantine/core";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import type { ReactNode } from "react";
import { useBrowser } from "../stores/BrowserProvider.js";
import { BrowserPanel } from "./BrowserPanel.js";
import { BrowserToolbar } from "./BrowserToolbar.js";

export function BrowserContainer({ active = true, renderToolbar }: PluginSidePanelProps<ReactNode>) {
  const browser = useBrowser();
  const { activeId, openIds, previews } = browser.state;
  const selected = active && activeId ? previews.get(activeId) : undefined;
  const managed = selected?.managedId != null;
  return <>
    {selected && renderToolbar(<BrowserToolbar key={JSON.stringify([browser.sessionId, selected.id])} url={selected.url}
      onNavigate={managed ? undefined : input => browser.navigate(selected.id, input)}
      onReload={() => browser.reload(selected.id)}
      onDelete={() => { if (managed) void browser.stop(selected.id); else browser.remove(selected.id); }}
      managed={managed} deleteDisabled={managed && (!browser.host.connected || selected.stopStatus === "loading")}/>)}
    {active && openIds.length === 0 && <Text size="sm" c="dimmed" className="m-auto p-4">No open previews</Text>}
    {selected?.stopStatus === "error" && <Text role="alert" size="xs" c="red" p="xs">Could not stop preview. Try again.</Text>}
    {openIds.map(id => {
      const preview = previews.get(id);
      if (!preview) return null;
      return <BrowserPanel key={JSON.stringify([browser.sessionId, id])} active={selected?.id === id}
        name={preview.name} url={preview.url} frameKey={JSON.stringify([preview.url, preview.revision])}/>;
    })}
  </>;
}
