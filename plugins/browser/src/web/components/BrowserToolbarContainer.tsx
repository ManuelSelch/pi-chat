import { useBrowser } from "../stores/BrowserProvider.js";
import { BrowserToolbar } from "./BrowserToolbar.js";

export function BrowserToolbarContainer() {
  const browser = useBrowser();
  if (!browser.sessionId) return null;
  return <BrowserToolbar key={browser.sessionId} preview={browser.preview}
    onAddressChange={browser.editAddress}
    onNavigate={() => browser.navigate(window.location.origin)}
    onReload={browser.reload}/>;
}
