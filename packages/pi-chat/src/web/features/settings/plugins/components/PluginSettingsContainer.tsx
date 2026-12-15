import { usePluginManagement } from "../../../../app/plugins/ManagedPlugins.js";
import { PluginSettings } from "./PluginSettings.js";

export function PluginSettingsContainer() {
  const plugins = usePluginManagement();
  return <PluginSettings plugins={plugins.plugins} connected={plugins.connected} busy={plugins.busy} scanning={plugins.scanning} rebuilding={plugins.rebuilding} error={plugins.error} notice={plugins.notice} onEnable={plugins.enable} onRestart={plugins.reload} onRescan={plugins.rescan}/>;
}
