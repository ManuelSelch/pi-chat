import type { ReactNode } from "react";
import type { PluginToolbarControls } from "@manuelselch/pi-sdk/plugins";
import { useBrowser } from "../stores/BrowserProvider.js";
import { BrowserToolbar } from "./BrowserToolbar.js";

export function BrowserToolbarContainer({ RefreshAction }: PluginToolbarControls<ReactNode>) {
  const browser = useBrowser();
  if (!browser.sessionId) return null;
  return <BrowserToolbar key={browser.sessionId} preview={browser.preview}
    onAddressChange={browser.editAddress}
    onNavigate={() => browser.navigate(window.location.origin)}
    onReload={browser.reload} RefreshAction={RefreshAction}/>;
}
