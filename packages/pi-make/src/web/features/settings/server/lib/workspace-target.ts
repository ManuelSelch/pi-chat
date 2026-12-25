import { defaultEndpoint, endpointError, type EndpointPage, type EndpointPreference } from "../utils/endpoint.js";
import { loadEndpoint } from "./endpoint-store.js";

const targetKey = "pi-chat:workspaceTarget";
type GetStorage = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;
const browserStorage: GetStorage = () => window.localStorage;
export interface WorkspaceTarget { base: EndpointPreference; active: EndpointPreference; switched: boolean }

export function loadWorkspaceTarget(page: EndpointPage = window.location, desktop = !!window.__piChatDesktop, getStorage = browserStorage): WorkspaceTarget {
  const base = desktop ? { endpoint: defaultEndpoint(page), override: "", hasStoredOverride: false } : loadEndpoint(page, getStorage);
  try {
    const stored = getStorage().getItem(targetKey)?.trim();
    if (stored && !endpointError(stored, page.protocol) && stored !== base.endpoint)
      return { base, active: { endpoint: stored, override: "", hasStoredOverride: false }, switched: true };
  } catch { /* The ordinary endpoint remains available. */ }
  return { base, active: base, switched: false };
}

export function saveWorkspaceTarget(endpoint: string | null, protocol: string, getStorage = browserStorage): string | undefined {
  const value = endpoint?.trim();
  if (endpoint !== null && !value) return "Enter a full WebSocket URL.";
  const error = value && endpointError(value, protocol);
  if (error) return error;
  try {
    const storage = getStorage();
    if (value) storage.setItem(targetKey, value);
    else storage.removeItem(targetKey);
  } catch { return "Could not save the workspace connection. The connection has not changed."; }
}

/** A browser preference can change the socket, never the meaning of native local controls. */
export function isDesktopLocalEndpoint(endpoint: string): boolean {
  return !!window.__piChatDesktop && endpoint === defaultEndpoint(window.location);
}

export function workspaceEndpointLabel(endpoint: string): string {
  const { host, hostname } = new URL(endpoint);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return host;
  return window.__piChatDesktop || navigator.platform.startsWith("Mac") ? "This Mac" : "This machine";
}
