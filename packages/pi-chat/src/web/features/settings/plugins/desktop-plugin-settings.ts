const statuses = ["unconfigured", "saved", "pending", "unavailable", "external"] as const;
export type DesktopPluginSettingsStatus = typeof statuses[number];
export type DesktopPluginSettings = Readonly<Partial<Record<string, DesktopPluginSettingsStatus>>>;

type DesktopPluginSettingsRequest = string | null | { reload: string; rebuild: boolean };
type NativePluginSettingsBridge = { postMessage(body: DesktopPluginSettingsRequest): Promise<unknown> };

export function pluginSettingsBridge(): NativePluginSettingsBridge | undefined {
  if (!window.__piChatDesktop) return;
  return (window as Window & { webkit?: { messageHandlers?: { piChatPluginSettings?: NativePluginSettingsBridge } } })
    .webkit?.messageHandlers?.piChatPluginSettings;
}

export async function desktopPluginSettings(bridge: NativePluginSettingsBridge, request: DesktopPluginSettingsRequest): Promise<DesktopPluginSettings> {
  const snapshot = await bridge.postMessage(request);
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) throw new Error("Missing native settings status.");
  return Object.fromEntries(Object.entries(snapshot).filter((entry): entry is [string, DesktopPluginSettingsStatus] =>
    statuses.includes(entry[1] as DesktopPluginSettingsStatus)));
}
