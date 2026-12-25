import type { PluginWidgetLinkContext } from "@manuelselch/pi-sdk/plugins";
import { previewUrl } from "../../domain/preview-url.js";
import { useBrowser } from "./BrowserProvider.js";

export function useWidgetLinkAction(context: PluginWidgetLinkContext) {
  const browser = useBrowser();
  const sessionId = context.sessionId;
  if (!sessionId || sessionId !== browser.sessionId) return null;
  let url: string;
  try { url = previewUrl(context.url, context.applicationOrigin); }
  catch { return null; }
  return { run: () => { browser.openUrl(sessionId, url, context.applicationOrigin); } };
}
