import { useRef, type ReactNode } from "react";
import { IconSettings } from "@tabler/icons-react";
import { WorkspaceModal } from "../../components/WorkspaceModal.js";
import { useOverlays } from "./OverlayController.js";

/** One persistent modal surface; feature containers retain their own state. */
export function WorkspaceNavigationContainer({ search, settings }: { search: ReactNode; settings: ReactNode }) {
  const overlays = useOverlays();
  const returnToHomeSearch = useRef(false);
  const showSettings = overlays.state.settings;
  const opened = showSettings || overlays.state.quickOpen;
  const lastView = useRef(showSettings);
  if (opened) lastView.current = showSettings;
  const displaySettings = lastView.current;

  function back() {
    returnToHomeSearch.current = overlays.settingsOrigin === "home";
    overlays.backFromSettings();
  }
  function close() {
    returnToHomeSearch.current = false;
    overlays.close(showSettings ? "settings" : "quickOpen");
  }

  return <WorkspaceModal opened={opened} onClose={close}
    title={displaySettings ? "Settings" : "Quick switcher"} header={displaySettings}
    icon={<IconSettings size={17} />} onBack={showSettings && overlays.settingsOrigin ? back : undefined}
    instantExit={returnToHomeSearch.current}
    returnFocusTarget={() => {
      if (!returnToHomeSearch.current) return null;
      returnToHomeSearch.current = false;
      return document.querySelector<HTMLElement>("[data-home-quick-open]");
    }}>
    <div hidden={displaySettings}>{search}</div>
    <div hidden={!displaySettings}>{settings}</div>
  </WorkspaceModal>;
}
