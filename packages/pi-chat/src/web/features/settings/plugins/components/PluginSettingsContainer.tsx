import { usePluginManagement } from "../../../../app/plugins/ManagedPlugins.js";
import { PluginSettings } from "./PluginSettings.js";

export function PluginSettingsContainer() {
  const plugins = usePluginManagement();
  return <PluginSettings plugins={plugins.plugins} connected={plugins.connected} busy={plugins.busy} error={plugins.error} onEnable={plugins.enable} onRestart={plugins.restart}/>;
}
