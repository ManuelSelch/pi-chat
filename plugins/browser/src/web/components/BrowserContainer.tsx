import { useBrowser } from "../stores/BrowserProvider.js";
import { BrowserPanel } from "./BrowserPanel.js";

export function BrowserContainer() {
  const browser = useBrowser();
  if (!browser.sessionId) return null;
  return <BrowserPanel url={browser.preview.url}
    frameKey={JSON.stringify([browser.sessionId, browser.preview.url, browser.preview.revision])}/>;
}
