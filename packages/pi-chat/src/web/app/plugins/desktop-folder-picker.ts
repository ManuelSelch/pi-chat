import { SDKError } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { defaultEndpoint } from "../../features/settings/server/utils/endpoint.js";

type FolderPickerBridge = { postMessage(path: string | null): Promise<unknown> };

/** A local workspace can still point at an external listener. The native bridge verifies ownership. */
export function desktopFolderPicker(endpoint: string, request: PluginUIHost["request"], createSession: PluginUIHost["createSession"]): PluginUIHost["openLocalFolderSession"] {
  if (!window.__piChatDesktop || endpoint !== defaultEndpoint(window.location)) return;
  const bridge = (window as Window & { webkit?: { messageHandlers?: { piChatFolderPicker?: FolderPickerBridge } } })
    .webkit?.messageHandlers?.piChatFolderPicker;
  if (!bridge) return;

  return (initialPath, signal) => request(async client => {
    const { connection, connectionId, serverInstanceId } = client.getState();
    if (signal.aborted || connection.phase !== "ready" || !connectionId || !serverInstanceId) return "handled";
    const path = initialPath?.startsWith("/") ? initialPath : null;
    const result = await bridge.postMessage(path);
    if (signal.aborted) return "handled";
    return request(async current => {
      const state = current.getState();
      if (client !== current || state.connection.phase !== "ready" || state.connectionId !== connectionId || state.serverInstanceId !== serverInstanceId) return "handled";
      if (!result || typeof result !== "object" || !("status" in result)) throw new Error("The macOS folder picker returned an invalid response.");
      if (result.status === "unavailable") return "unavailable";
      if (result.status === "cancelled") return "handled";
      if (result.status !== "selected" || !("path" in result) || typeof result.path !== "string" || !result.path.startsWith("/") || result.path.includes("\0"))
        throw new Error("The macOS folder picker returned an invalid path.");
      try { await createSession(result.path, signal); }
      catch (error) {
        if (error instanceof SDKError && error.outcome === "unknown") throw new Error(`${error.message} The server outcome is unknown; no retry was sent.`);
        throw error;
      }
      return "handled";
    });
  });
}
