import { useEffect, useState } from "react";
import { usePluginManagement } from "../../../../app/plugins/ManagedPlugins.js";
import { desktopPluginSettings, pluginSettingsBridge, type DesktopPluginSettings } from "../desktop-plugin-settings.js";
import { PluginSettings } from "./PluginSettings.js";

export function PluginSettingsContainer({ visible, localDesktop = true }: { visible?: boolean; localDesktop?: boolean }) {
  const plugins = usePluginManagement();
  const [desktopSettings, setDesktopSettings] = useState<DesktopPluginSettings>();
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState<string>();
  const [bridge] = useState(() => localDesktop ? pluginSettingsBridge() : undefined);
  useEffect(() => {
    if (!bridge || !visible) return;
    let active = true;
    void desktopPluginSettings(bridge, null).then(result => {
      if (active) { setDesktopSettings(result); setSettingsError(undefined); }
    }, () => {
      if (active) setSettingsError("Could not load desktop plugin settings.");
    });
    return () => { active = false; };
  }, [bridge, visible, plugins.connected]);

  function configure(id: string) {
    if (!bridge || settingsBusy) return;
    setSettingsBusy(true);
    setSettingsError(undefined);
    void desktopPluginSettings(bridge, id).then(setDesktopSettings, () => {
      setSettingsError("Could not open desktop plugin settings.");
    }).finally(() => setSettingsBusy(false));
  }

  function reload(id: string, rebuild = false) {
    const status = desktopSettings?.[id];
    if (!bridge || (status !== "pending" && status !== "unavailable")) {
      plugins.reload(id, rebuild);
      return;
    }
    plugins.reload(id, rebuild, async () => {
      setSettingsError(undefined);
      setDesktopSettings(await desktopPluginSettings(bridge, { reload: id, rebuild }));
    });
  }

  return <PluginSettings plugins={plugins.plugins} connected={plugins.connected} busy={plugins.busy} scanning={plugins.scanning} rebuilding={plugins.rebuilding}
    error={plugins.error} notice={plugins.notice} onEnable={plugins.enable} onRestart={reload} onRescan={plugins.rescan}
    desktopSettings={desktopSettings} settingsBusy={settingsBusy} settingsError={settingsError} onConfigure={bridge ? configure : undefined}/>;
}
