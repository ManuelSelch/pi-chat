import { useRef } from "react";
import { selectSettings } from "../../../app/stores/chat-selectors.js";
import { useAppController } from "../../../app/AppControllerContext.js";
import { useOverlays } from "../../../app/overlays/OverlayController.js";
import { useAgentation } from "../preferences/hooks/use-agentation.js";
import { PluginUIOutlet } from "../../../app/plugins/PluginProvider.js";
import { useTranscriptDensity } from "../preferences/hooks/use-transcript-density.js";
import { SettingsDialog } from "./SettingsDialog.js";
import { ServerSettingsContainer } from "../server/index.js";
import { VersionsContainer } from "../versions/components/VersionsContainer.js";

export function SettingsContainer() {
  const chat = useAppController(selectSettings);
  const overlays = useOverlays();
  const { app } = chat;
  const agentation = useAgentation();
  const transcript = useTranscriptDensity();
  const returnToHomeSearch = useRef(false);

  function back() {
    returnToHomeSearch.current = overlays.settingsOrigin === "home";
    overlays.backFromSettings();
  }
  function close() {
    returnToHomeSearch.current = false;
    overlays.close("settings");
  }
  
  return (
    <SettingsDialog
      agentationEnabled={agentation.enabled}
      setAgentationEnabled={agentation.setEnabled}
      opened={overlays.state.settings}
      onClose={close}
      onBack={overlays.settingsOrigin ? back : undefined}
      instantExit={overlays.state.quickOpen || returnToHomeSearch.current}
      returnFocusTarget={() => {
        if (!returnToHomeSearch.current) return null;
        returnToHomeSearch.current = false;
        return document.querySelector<HTMLElement>("[data-home-quick-open]");
      }}
      serverSettings={<ServerSettingsContainer preference={chat.serverEndpoint} connected={app.connection === "open"} failed={app.connection !== "open" && !!app.error} />}
      versions={<VersionsContainer />}
      pluginFeatureToggles={<PluginUIOutlet placement="settings.feature-toggles" />}
      transcriptDensity={transcript.density}
      setTranscriptDensity={transcript.setDensity}
    />
  );
}
