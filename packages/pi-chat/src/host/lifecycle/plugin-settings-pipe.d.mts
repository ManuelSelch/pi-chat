export interface DesktopPluginSettings {
  revisions: Record<string, string>;
  values: Record<string, Record<string, string | boolean>>;
  unavailable?: Record<string, string>;
}
export const pluginSettingsFlag: "--desktop-plugin-settings";
export function readPluginSettings(input?: NodeJS.ReadableStream): Promise<DesktopPluginSettings>;
