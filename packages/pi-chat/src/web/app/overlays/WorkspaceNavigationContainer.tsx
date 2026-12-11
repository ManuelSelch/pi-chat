import { useRef, type ReactNode } from "react";
import { IconSettings } from "@tabler/icons-react";
import { WorkspaceModal } from "../../components/WorkspaceModal.js";
import { usePluginWorkspace } from "../plugins/PluginProvider.js";
import { useOverlays } from "./OverlayController.js";

/** One persistent modal surface; feature containers retain their own state. */
export function WorkspaceNavigationContainer({ search, settings }: { search: ReactNode; settings: ReactNode }) {
  const overlays = useOverlays();
  const workspace = usePluginWorkspace();
  const returnToHomeSearch = useRef(false);
  const showSettings = overlays.state.settings;
  const opened = !!workspace || showSettings || overlays.state.quickOpen;
  const lastView = useRef(showSettings);
  if (opened) lastView.current = showSettings;
  const displaySettings = lastView.current;

  function back() {
    if (workspace) { workspace.onClose(); overlays.resumeQuickSwitcher(); return; }
    returnToHomeSearch.current = overlays.settingsOrigin === "home";
    overlays.backFromSettings();
  }
  function close() {
    returnToHomeSearch.current = false;
    workspace?.onClose();
    overlays.close(showSettings ? "settings" : "quickOpen");
  }

  return <WorkspaceModal opened={opened} onClose={close}
    title={workspace?.title ?? (displaySettings ? "Settings" : "Quick switcher")} header={!!workspace || displaySettings} focusContent={!!workspace}
    icon={<IconSettings size={17} />} onBack={workspace || (showSettings && overlays.settingsOrigin) ? back : undefined}
    hideScrollbar={!workspace && displaySettings} instantExit={returnToHomeSearch.current}
    returnFocusTarget={() => {
      if (!returnToHomeSearch.current) return null;
      returnToHomeSearch.current = false;
      return document.querySelector<HTMLElement>("[data-home-quick-open]");
    }}>
    <div hidden={!!workspace || displaySettings}>{search}</div>
    <div hidden={!!workspace || !displaySettings}>{settings}</div>
    {workspace?.content}
  </WorkspaceModal>;
}
