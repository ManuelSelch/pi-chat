import type { DesktopPluginSettings } from "./plugin-settings-pipe.mjs";

export function forwardPluginReload(instance: string, settings: DesktopPluginSettings): Promise<void>;
export function startDesktopPluginControl(instance: string, initial: DesktopPluginSettings | undefined, allowed: ReadonlySet<string>,
  apply: (id: string, values: Record<string, string | boolean> | undefined, rebuild: boolean) => Promise<void>): Promise<() => void>;
