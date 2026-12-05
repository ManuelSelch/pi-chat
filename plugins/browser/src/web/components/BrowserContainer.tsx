import { useBrowser } from "../stores/BrowserProvider.js";
import { BrowserPanel } from "./BrowserPanel.js";

export function BrowserContainer() {
  const browser = useBrowser();
  if (!browser.sessionId) return null;
  return <BrowserPanel preview={browser.preview}
    frameKey={JSON.stringify([browser.sessionId, browser.preview.url, browser.preview.revision])}
    onAddressChange={browser.editAddress}
    onNavigate={() => browser.navigate(window.location.origin)}
    onReload={browser.reload} onClear={browser.clear} />;
}
